import test from 'node:test'
import assert from 'node:assert/strict'
import { Sprint, control, STEP } from '../src/race.ts'
import { at, heading } from '../src/road.ts'

// Short race fixture for deterministic steering and photo-finish tests.
const LENGTH = 200
function tick(r, frames, changes = {}) {
  const input = { ...control(), ...changes }
  for (let i = 0; i < frames; i++) r.tick(STEP, input)
}
function start() {
  const r = new Sprint(false, 200)
  r.start()
  tick(r, 270)
  assert.equal(r.phase, 'run')
  return r
}
function race(ride) {
  const r = start()
  for (let i = 0; i < 3600 && r.phase === 'run'; i++) tick(r, 1, { gas: true, ...ride(r) })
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
    assert.ok(Math.abs(heading(i) - heading(i + 1)) < 0.034)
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
  const r = new Sprint(false, 200)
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
  const wall = start()
  Object.assign(wall.you, { s: 43, x: -4.95, v: 9, yaw: -0.25 })
  tick(wall, 4, { gas: true })
  assert.equal(wall.lastContact, 'Guardrail')
  assert.ok(wall.you.x > -5.23 && wall.you.v < 6.3 && !wall.you.fall)
  assert.equal(wall.impacts, 1)
  tick(wall, 20, { gas: true, steer: 1 })
  assert.equal(wall.impacts, 1)
  assert.ok(wall.you.x > -5)
})

test('unsteered run collides, keeps last place and time during rollout, resets on retry', () => {
  const r = race(() => ({}))
  assert.ok(r.falls >= 2)
  assert.equal(r.events.filter((e) => e === 'wake').length, r.falls)
  assert.equal(r.place, 4)
  assert.ok(r.time > 14 && r.time < 29)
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

test('holding maximum throttle and boost cannot follow the turns', () => {
  const r = race(() => ({ boost: true }))
  assert.equal(r.place, 4)
  assert.ok(r.falls >= 3)
  assert.equal(r.events.filter((e) => e === 'wake').length, r.falls)
  assert.ok(r.time > 15)
})
test('digital steering, a brake before the hairpin and late boost beat the pack', () => {
  // Fixed digital presses. No feedback from heading or lateral offset.
  const r = race(({ you: { s }, time }) => ({
    attack: time > 0.86 && time < 1.04,
    gas: s < 69 || s > 101,
    steer: (s >= 25 && s < 53) || (s >= 150 && s < 189) ? 1 : s >= 84 && s < 113 ? -1 : 0,
    brake: s >= 69 && s < 78,
    boost: s >= 158,
  }))
  assert.equal(r.hits, 1)
  assert.equal(r.impacts, 0)
  assert.equal(r.falls, 0)
  assert.equal(r.place, 1)
  assert.ok(r.time > 8 && r.time < 8.65)
  assert.ok(r.fuel < 0.5)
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
    assert.ok(r.time > 0 && r.time < STEP)
  }
})

test('inertia persists after release and straight input does not self-centre', () => {
  const r = start()
  r.pack = []
  r.you.x = 1.2
  tick(r, 120, { gas: true })
  assert.ok(Math.abs(r.you.x - 1.2) < 1e-6)
  tick(r, 20, { gas: true, steer: -1 })
  const x = r.you.x
  assert.ok(x < 1.2 && r.you.tilt > 0)
  tick(r, 10, { gas: true })
  assert.ok(r.you.x < x && r.you.yaw < 0)
})
test('brake cue appears at speed, stays latched until the bike slows and clears before exit', () => {
  const r = start()
  Object.assign(r.you, { s: 71, v: 31 })
  assert.equal(r.bend.turn.name, 'Harbor Hairpin')
  assert.equal(r.bend.slow, true)
  tick(r, 55, { gas: true, brake: true })
  assert.ok(r.you.braking && r.bend.slow)
  tick(r, 17, { gas: true, brake: true })
  assert.equal(r.bend.slow, false)
  assert.ok(r.you.v < r.bend.limit)
})
test('a committed swing misses a rival who leaves reach before contact', () => {
  const r = start()
  tick(r, 93, { gas: true })
  tick(r, 3, { gas: true, attack: true })
  assert.equal(r.you.side, -1)
  r.pack[0].shove = -14
  tick(r, 31, { gas: true })
  assert.equal(r.hits, 0)
  assert.equal(r.pack[0].balance, 100)
})
test('a successful strike leaves a second chance to knock down, only after release', () => {
  const r = start()
  tick(r, 80, { gas: true })
  tick(r, 40, { gas: true, attack: true })
  assert.equal(r.pack[0].balance, 48)
  tick(r, 39, { gas: true })
  tick(r, 30, { gas: true, attack: true })
  assert.equal(r.hits, 2)
  assert.equal(r.knockouts, 1)
  assert.equal(r.pack[0].balance, 0)
  assert.ok(r.pack[0].fall?.age > 0)
})
test('early defence absorbs a blow, late defence opens a counterattack', () => {
  for (const perfect of [false, true]) {
    const r = start()
    tick(r, perfect ? 221 : 171, { gas: true })
    assert.equal(r.threat, r.pack[0])
    tick(r, perfect ? 25 : 75, { gas: true, guard: true })
    assert.equal(r.blocks, 1)
    assert.equal(r.you.balance, 100)
    assert.ok(r.events.includes(perfect ? 'parry' : 'block'))
    assert.equal(r.you.counter > 0, perfect)
    tick(r, 32, { gas: true, attack: true })
    assert.equal(r.hits, 1)
    assert.equal(r.knockouts, perfect ? 1 : 0)
  }
})
test('holding guard drains stamina, locks guard and suppresses boost while active', () => {
  const r = start()
  r.pack = []
  tick(r, 240, { gas: true, guard: true, boost: true })
  assert.equal(r.fuel, 1)
  assert.ok(r.you.stamina < 0.06)
  tick(r, 20, { gas: true, guard: true })
  assert.equal(r.you.guard, 0)
  assert.ok(r.you.guardLock > 0.5)
})
test('high speed impact separates the bike, freezes on pause and recovers clear of traffic', () => {
  const r = start()
  Object.assign(r.you, { s: 99, x: -3.8, v: 26 })
  r.cars[1].s = 103
  tick(r, 3, { gas: true })
  assert.equal(r.lastContact, 'Traffic')
  assert.equal(r.falls, 1)
  assert.equal(r.you.v, 0)
  assert.ok(r.cars[1].v > -8 && r.cars[1].v < 0)
  tick(r, 80, { gas: true })
  const fall = r.you.fall
  assert.ok(fall.position.distanceTo(fall.joints[0].pos) > 1.1)
  assert.ok(fall.s < fall.origin - 1 && r.cars[1].v < -9)
  r.pause()
  const before = JSON.stringify([fall.age, fall.position, fall.joints.map((j) => j.pos)])
  tick(r, 120, { gas: true })
  assert.equal(JSON.stringify([fall.age, fall.position, fall.joints.map((j) => j.pos)]), before)
  r.resume()
  r.cars.push({ s: 105, x: 0, v: 0 })
  tick(r, 234, { gas: true })
  assert.ok(!r.you.fall)
  assert.ok(r.you.invulnerable > 1 && r.you.v > 7)
  assert.ok(Math.abs(r.you.x) > 1.65)
  assert.equal(r.events.filter((e) => e === 'wake').length, 1)
})
test('a sliding bike alone cannot trigger the finish', () => {
  const r = start()
  Object.assign(r.you, { s: 198, x: -4.4, v: 37, yaw: -0.49 })
  tick(r, 90, { gas: true })
  assert.ok(r.you.fall.s > LENGTH)
  assert.equal(r.phase, 'run')
  assert.equal(r.you.finish, Infinity)
  tick(r, 228, { gas: true })
  assert.ok(!r.you.fall)
  assert.ok(r.you.s < LENGTH)
  tick(r, 60, { gas: true })
  assert.equal(r.phase, 'finish')
})

test('one swing cannot hit two riders on the same side', () => {
  const r = start()
  Object.assign(r.pack[0], { x: -0.55, s: 0.17 })
  Object.assign(r.pack[1], { x: -1.63, s: -0.44, cool: 1 })
  tick(r, 28, { gas: true, attack: true })
  assert.equal(r.hits, 1)
  assert.equal(r.pack[0].balance, 48)
  assert.equal(r.pack[1].balance, 100)
})

test('a collision that pushes the rider away during wind-up prevents a phantom hit', () => {
  const r = start()
  Object.assign(r.pack[0], { x: -0.55, s: 0.17 })
  Object.assign(r.pack[1], { x: -0.62, s: -0.44, cool: 1 })
  tick(r, 45, { gas: true, attack: true })
  assert.ok(r.impacts > 0)
  assert.equal(r.hits, 0)
  assert.equal(r.hitStop, 0)
  assert.equal(r.pack[0].balance, 100)
  r.dispose()
})
