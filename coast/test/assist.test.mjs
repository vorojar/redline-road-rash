import test from 'node:test'
import assert from 'node:assert/strict'
import { Sprint, control, STEP } from '../src/race.ts'

function simulate(input, check) {
  const r = new Sprint(true, 200)
  r.start()
  let kicks = 0,
    braked = false,
    swung = false
  try {
    for (let i = 0; i < 1900 && r.phase !== 'finish'; i++) {
      r.tick(STEP, { ...control(), gas: true, ...input(r) })
      const p = r.you
      if (p.braking && p.s < 110) braked = true
      if (!swung && p.swing > 0 && p.kick) kicks++
      swung = p.swing > 0
      assert.ok(Math.abs(p.x) < 5.4)
    }
    assert.equal(r.phase, 'finish')
    assert.equal(r.falls, 0)
    assert.equal(r.impacts, 0)
    check(r, kicks, braked)
  } finally {
    r.dispose()
  }
}
test('holding only the throttle starts, brakes for bends and reaches 200 m without crashing', () => {
  simulate(
    () => ({}),
    (r, kicks, braked) => {
      assert.ok(braked)
      assert.equal(r.you.s, 200)
      assert.equal(r.hits, 0)
      assert.ok(r.time < 11)
      assert.ok(r.you.balance < 100)
    },
  )
})
test('attack while accelerating selects a side and chains punches into kicks and knockouts', () => {
  simulate(
    (r) => ({ attack: r.time % 0.62 < 0.19 }),
    (r, kicks) => {
      assert.ok(kicks >= 1 && r.hits >= 4 && r.knockouts >= 2)
      assert.equal(r.place, 1)
    },
  )
})
for (const [steer, reason, carIndex] of [
  [-1, 'Head-on collision', 1],
  [1, 'Rear-end collision', 0],
]) {
  test('explicit steering overrides traffic assist: ' + reason, () => {
    const r = new Sprint(true, 200)
    r.start()
    try {
      let warning = false
      const c = { ...control(), gas: true, steer }
      for (let i = 0; i < 1300 && !r.impacts; i++) {
        r.tick(STEP, c)
        if (r.hazard) warning = true
        assert.ok(Math.abs(r.you.x) < 5.4)
      }
      assert.equal(warning, true)
      assert.equal(r.crashLabel, reason)
      assert.equal(r.lastContact, 'Traffic')
      assert.equal(r.impacts, 1)
      assert.equal(r.falls, 1)
      assert.equal(r.you.v, 0)
      assert.ok(r.you.s > 80 && r.you.s < 125)
      assert.ok(Math.abs(r.cars[carIndex].v - (steer < 0 ? -11 : 7.1)) > 1)
      const fall = r.you.fall
      for (let i = 0; i < 80; i++) r.tick(STEP, control())
      assert.ok(fall.joints[0].pos.distanceTo(fall.position) > 0.5)
      for (let i = 0; i < 1750 && r.phase !== 'finish'; i++) r.tick(STEP, { ...control(), gas: true })
      assert.equal(r.phase, 'finish')
      assert.equal(r.you.s, 200)
      assert.equal(r.falls, 1)
      assert.equal(r.you.fall, null)
    } finally {
      r.dispose()
    }
  })
}
test('letting go after the oncoming traffic warning leaves room to dodge', () => {
  let warned = false
  simulate(
    (r) => {
      if (r.hazard) warned = true
      return { steer: warned ? 0 : -1 }
    },
    (r) => {
      assert.equal(warned, true)
      assert.equal(r.hazard, '')
    },
  )
})
test('a side scrape slows and deflects the rider without a forced fall', () => {
  const r = new Sprint(true, 200)
  r.start()
  r.pack = []
  r.cars = [{ s: 20, x: 3.58, v: 16 }]
  Object.assign(r.you, { s: 20, x: 2.05, v: 16 })
  try {
    for (let i = 0; i < 330 && !r.impacts; i++) r.tick(STEP, { ...control(), gas: true, steer: 1 })
    assert.equal(r.crashLabel, 'Side impact')
    assert.equal(r.impacts, 1)
    assert.ok(r.you.shove < 0 && r.you.v < 16 && r.you.v > 0)
    assert.equal(r.falls, 0)
    assert.ok(r.burst.x > r.you.x && r.burst.x < r.cars[0].x)
  } finally {
    r.dispose()
  }
})
test('brake holds still without reversing, pause freezes and restarting keeps assist', () => {
  const r = new Sprint(true, 200)
  r.start()
  for (let i = 0; i < 375; i++) r.tick(STEP, { ...control(), brake: true })
  assert.equal(r.you.v, 0)
  r.pause()
  const t = r.time
  r.tick(STEP, control())
  assert.equal(r.time, t)
  r.resume()
  r.tick(STEP, control())
  assert.equal(r.you.v, 0)
  r.tick(STEP, { ...control(), gas: true })
  assert.ok(r.you.v > 0)
  r.start()
  assert.ok(r.assisted && r.time === 0 && r.hits === 0)
  r.dispose()
})

test('assisted launch waits for throttle even with steering, boost and attack held', () => {
  const r = new Sprint()
  r.start()
  try {
    const grid = r.pack.map((b) => b.s)
    for (let i = 0; i < 600; i++) r.tick(STEP, { ...control(), steer: 1, attack: true, boost: true })
    assert.equal(r.phase, 'run')
    assert.equal(r.time, 0)
    assert.equal(r.you.s, 0)
    assert.equal(r.you.v, 0)
    assert.equal(r.fuel, 1)
    assert.deepEqual(
      r.pack.map((b) => b.s),
      grid,
    )
    r.tick(STEP, { ...control(), gas: true })
    assert.ok(r.you.v > 0 && r.time > 0)
  } finally {
    r.dispose()
  }
})

test('releasing throttle coasts to rest without a boost or a rival pulling the bike along', () => {
  const r = new Sprint()
  r.start()
  try {
    for (let i = 0; i < 366; i++) r.tick(STEP, { ...control(), gas: true })
    const start = r.you.s,
      speed = r.you.v
    const fuel = r.fuel
    r.tick(STEP, { ...control(), boost: true })
    assert.ok(r.you.v > 0 && r.you.v < speed)
    assert.equal(r.boosting, false)
    assert.equal(r.fuel, fuel)
    assert.equal(r.you.braking, false)
    r.pack = []
    r.cars = []
    for (let i = 0; i < 640; i++) r.tick(STEP, control())
    assert.ok(r.you.s > start)
    assert.equal(r.you.v, 0)
    const stop = r.you.s
    for (let i = 0; i < 120; i++) r.tick(STEP, { ...control(), boost: true })
    assert.equal(r.you.s, stop)
    r.tick(STEP, { ...control(), gas: true })
    assert.ok(r.you.v > 0)
  } finally {
    r.dispose()
  }
})

test('braking overrides held throttle and boost, and a remount waits for gas', () => {
  const r = new Sprint()
  r.start()
  r.cars = []
  r.pack = []
  try {
    for (let i = 0; i < 390; i++) r.tick(STEP, { ...control(), gas: true })
    const speed = r.you.v
    assert.ok(speed > 9)
    const brake = { ...control(), gas: true, brake: true, boost: true }
    r.tick(STEP, brake)
    assert.ok(r.you.braking && r.you.v < speed)
    assert.equal(r.boosting, false)
    for (let i = 0; i < 150; i++) r.tick(STEP, brake)
    assert.equal(r.you.v, 0)
    assert.ok(Math.abs(r.you.pitch) < 0.001)
    for (let i = 0; i < 90; i++) r.tick(STEP, { ...control(), gas: true })
    r.crash(r.you, 1)
    for (let i = 0; i < 340; i++) r.tick(STEP, control())
    assert.equal(r.you.fall, null)
    assert.equal(r.you.v, 0)
    r.tick(STEP, { ...control(), gas: true })
    assert.ok(r.you.v > 0)
  } finally {
    r.dispose()
  }
})
