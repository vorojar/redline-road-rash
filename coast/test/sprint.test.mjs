import test from 'node:test'
import assert from 'node:assert/strict'
import { Sprint, control, LENGTH } from '../src/race.ts'
import { at, heading } from '../src/road.ts'

function tick(r, frames, changes = {}) {
  const input = { ...control(), ...changes }
  for (let i = 0; i < frames; i++) r.tick(1 / 120, input)
}
function start() {
  const r = new Sprint()
  r.start()
  tick(r, 270)
  assert.equal(r.phase, 'run')
  return r
}
function race(ride) {
  const r = start()
  for (let i = 0; i < 1800 && r.phase === 'run'; i++) tick(r, 1, { gas: true, ...ride(r) })
  assert.equal(r.phase, 'finish')
  assert.equal(r.you.s, 200)
  assert.equal(r.time, r.you.finish)
  assert.equal(r.events.filter((e) => e === 'finish').length, 1)
  return r
}

test('the finish lies 200 one-metre stations along the curved centreline', () => {
  assert.equal(LENGTH, 200)
  let distance = 0
  for (let i = 0; i < LENGTH; i++) {
    const p = at(i),
      q = at(i + 1)
    distance += Math.hypot(p.x - q.x, p.z - q.z)
    assert.ok(Math.abs(p.distanceTo(at(i, 5.16)) - 5.16) < 1e-7)
    assert.ok(Math.abs(heading(i) - heading(i + 1)) < 0.017)
  }
  assert.ok(Math.abs(distance - 200) < 1e-6)
  assert.ok(heading(72) > heading(0) + 0.5 && heading(140) < 0.1)
})

test('three starting beats, all bikes wait for first throttle', () => {
  const r = start()
  assert.deepEqual(r.events, ['beep', 'beep', 'beep', 'go'])
  const grid = [r.you, ...r.pack, ...r.cars].map((v) => v.s)
  tick(r, 600, { boost: true, attack: true })
  assert.deepEqual(
    [r.you, ...r.pack, ...r.cars].map((v) => v.s),
    grid,
  )
  assert.equal(r.time, 0)
  assert.equal(r.fuel, 1)
  assert.equal(r.hits, 0)
  tick(r, 60, { gas: true })
  assert.ok(r.you.s > 1 && r.time > 0.49)
})

test('pause freezes the countdown, then freezes motion, fuel and the race clock', () => {
  const r = new Sprint()
  r.start()
  for (const phase of ['count', 'run']) {
    tick(r, 48, { gas: true, boost: true })
    assert.equal(r.phase, phase)
    r.pause()
    const saved = JSON.stringify(r)
    tick(r, 250, { gas: true, attack: true, boost: true })
    assert.equal(JSON.stringify(r), saved)
    r.resume()
    assert.equal(r.phase, phase)
    tick(r, 225, { gas: true })
  }
})

test('a held attack lands once on the left rival and pushes them outward', () => {
  const r = start()
  tick(r, 120, { gas: true })
  assert.equal(r.nearest, r.pack[0])
  const prev = r.pack[0].x
  tick(r, 30, { gas: true, attack: true })
  assert.equal(r.hits, 1)
  assert.equal(r.you.side, -1)
  assert.ok(r.pack[0].x < prev && r.pack[0].v < r.you.v)
  tick(r, 150, { gas: true, attack: true })
  assert.equal(r.events.filter((e) => e === 'swish').length, 1)
})

test('a missed attack does not credit a hit', () => {
  const r = start()
  r.pack.forEach((b) => (b.s += 30))
  tick(r, 35, { gas: true, attack: true })
  assert.equal(r.hits, 0)
  assert.equal(r.events.includes('impact'), false)
})

test('brake takes priority, wall impact costs speed and prevents escape', () => {
  const r = start()
  tick(r, 120, { gas: true })
  const before = r.you.v
  tick(r, 12, { brake: true, gas: true, boost: true })
  assert.ok(r.you.v < before)
  assert.equal(r.fuel, 1)
  r.you.x = 4.94
  tick(r, 1, { gas: true, steer: 1 })
  assert.ok(r.you.x < 4.95 && r.you.v < before * 0.4)
  assert.equal(r.impacts, 1)
  tick(r, 20, { steer: 1, gas: true })
  assert.equal(r.impacts, 1)
})

test('unsteered run collides, keeps last place and time during rollout, resets on retry', () => {
  const r = race(() => ({}))
  assert.equal(r.impacts, 1)
  assert.equal(r.place, 4)
  assert.ok(r.time > 8 && r.time < 10)
  const finish = r.time
  tick(r, 480, { gas: true })
  assert.equal(r.you.s, LENGTH)
  assert.equal(r.place, 4)
  assert.equal(r.time, finish)
  assert.ok(r.coast > 0)
  r.start()
  assert.equal(r.phase, 'count')
  assert.equal(r.hits + r.impacts + r.time + r.you.s + r.coast, 0)
  assert.equal(r.fuel, 1)
})

test('combining attack, boost and a short left steer wins without a crash', () => {
  const r = race((r) => ({
    attack: r.time > 1.3,
    boost: r.time > 2.5,
    steer: r.you.s > 95 && r.you.s < 103 ? -1 : 0,
  }))
  assert.equal(r.hits, 1)
  assert.equal(r.impacts, 0)
  assert.equal(r.place, 1)
  assert.equal(r.fuel, 0)
  assert.ok(r.time > 6 && r.time < 7)
  assert.ok(r.events.includes('pass'))
  tick(r, 300)
  assert.equal(r.place, 1)
})

test('a rider who crosses in the same tick is ranked by interpolated time', () => {
  for (const lead of [true, false]) {
    const r = start()
    r.you.s = 199.87
    r.you.v = 32
    Object.assign(r.pack[1], { s: lead ? 199.95 : 199.78, v: 32 })
    tick(r, 1, { gas: true })
    assert.equal(r.place, lead ? 2 : 1)
    assert.ok(r.time > 0 && r.time < 1 / 120)
  }
})
