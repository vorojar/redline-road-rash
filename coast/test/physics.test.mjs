import test from 'node:test'
import assert from 'node:assert/strict'
import { Sprint, STEP, control } from '../src/race.ts'
function solo() {
  const race = new Sprint(false, 200)
  race.start()
  race.pack = []
  race.cars = []
  for (let i = 0; i < 270; i++) race.tick(STEP, control())
  return race
}
test('the old 125 km/h shortcut can no longer clear the three bends at full throttle', () => {
  const r = solo()
  for (let i = 0; i < 1250 && r.phase === 'run' && !r.impacts; i++) {
    const s = r.you.s
    r.tick(STEP, {
      ...control(),
      gas: true,
      steer: s >= 32 && s < 52 ? 1 : s >= 78 && s < 125 ? -1 : s >= 146 && s < 178 ? 1 : 0,
      boost: s >= 154,
    })
  }
  assert.ok(r.impacts > 0 && r.you.s < 126)
})
import { at, locate, heading } from '../src/road.ts'
import { junction } from '../src/layout.ts'
function drive(r, steps, input = {}) {
  const state = { ...control(), ...input }
  for (let i = 0; i < steps; i++) r.tick(STEP, state)
}

test('road projection round trips centre, shoulder and marina in world coordinates', () => {
  for (let s = -10; s < 223; s += 0.4) {
    for (const x of [-5, 0, 5, Math.abs(s - junction) < 3 ? 21 : 7]) {
      const p = locate(at(s, x), s - 0.4)
      assert.ok(Math.abs(p.x - x) < 0.0001 && Math.abs(p.s - s) < 0.0001)
    }
  }
})
test('short brake holds still, sustained brake reverses and gas drives forward again', () => {
  const r = solo()
  drive(r, 35, { brake: true })
  assert.equal(r.you.v, 0)
  drive(r, 170, { brake: true, boost: true })
  assert.ok(r.you.v < -4 && r.you.s < -3)
  assert.equal(r.fuel, 1)
  const z = r.you.worldZ
  drive(r, 130, { gas: true })
  assert.ok(r.you.v > 6 && r.you.worldZ < z)
  r.dispose()
})
test('a slow right U turn faces back down the road and loses progress', () => {
  const r = solo(),
    p = r.you
  Object.assign(p, { s: 12, x: -3, v: 4 })
  for (let i = 0; i < 425 && Math.abs(p.yaw) < 3.06; i++) drive(r, 1, { steer: 1, gas: p.v <= 4 })
  assert.ok(Math.abs(p.yaw) > 3 && p.x > 1.8)
  const before = p.s
  drive(r, 90, { gas: true })
  assert.ok(p.s < before - 5 && p.worldZ > -9)
  assert.equal(r.impacts, 0)
  r.dispose()
})
test('turning on the brakes consumes grip, a 125 km/h hairpin entry runs wide even at full lock', () => {
  const r = solo(),
    p = r.you
  Object.assign(p, { s: 78, x: 0, v: 125 / 3.6 })
  for (let i = 0; i < 210 && !r.impacts; i++) drive(r, 1, { steer: -1, gas: true })
  assert.ok(r.falls === 1 && p.s < 126 && p.x > 5)
  r.dispose()
})
test('rear breakaway visibly separates travel and aim, then countersteering restores grip', () => {
  const r = solo(),
    p = r.you
  Object.assign(p, { s: 12, x: -1.5, v: 19 })
  drive(r, 65, { gas: true, steer: 1, drift: true, boost: true })
  assert.ok(p.slide > 0.96 && p.slip > 0.38 && p.yaw > p.course - heading(p.s) + 0.38)
  assert.equal(r.fuel, 1)
  drive(r, 54, { steer: -1 })
  assert.ok(p.slide < 0.12 && Math.abs(p.slip) < 0.08)
  assert.equal(r.falls, 0)
  r.dispose()
})
test('holding a powered slide on full lock loses the rear, and never grants a free finish', () => {
  const r = solo(),
    p = r.you
  Object.assign(p, { s: 15, x: 0, v: 24 })
  for (let i = 0; i < 210 && !p.fall; i++) drive(r, 1, { gas: true, drift: true, steer: 1 })
  assert.equal(r.lastContact, 'Rear slide')
  assert.equal(r.falls, 1)
  assert.equal(p.finish, Infinity)
  r.dispose()
})
test('marina is a drivable side street with a physical end wall', () => {
  const r = solo(),
    p = r.you
  Object.assign(p, { s: junction, x: 0, v: 13, yaw: Math.PI / 2 })
  drive(r, 91, { gas: true })
  assert.ok(p.x > 10 && Math.abs(p.s - junction) < 0.02 && !p.fall)
  drive(r, 55, { gas: true })
  assert.equal(r.lastContact, 'Pier end')
  assert.ok(p.fall && p.x < 22.2)
  r.dispose()
})
test('a side-on approach hits actual storefront geometry beyond the curb', () => {
  const r = solo()
  Object.assign(r.you, { s: 179, x: 4, v: 12, yaw: Math.PI / 2 })
  drive(r, 32, { gas: true })
  assert.equal(r.lastContact, 'Storefront')
  assert.ok(r.you.x > 6.5 && r.falls === 1)
  r.dispose()
})
test('manual recovery is edge triggered, costs distance and cannot replenish fuel', () => {
  const r = solo()
  drive(r, 103, { gas: true, boost: true, steer: 1 })
  const before = r.you.s,
    fuel = r.fuel
  drive(r, 220, { reset: true })
  assert.equal(r.resets, 1)
  assert.ok(r.you.s <= before - 2.99 && Math.abs(r.you.yaw) < 0.01)
  assert.equal(r.fuel, fuel)
  assert.equal(r.you.v, 0)
  r.dispose()
})
test('a real wreck trips following riders, restart frees the previous physics world', () => {
  const r = new Sprint(false, 200)
  r.start()
  drive(r, 270)
  // Put a stationary wreck directly ahead. A free-running pack may
  // legitimately avoid a crash at the outside of the first turn.
  r.cars = []
  r.pack = r.pack.slice(0, 1)
  Object.assign(r.you, { s: 0, x: -1, v: 23 })
  Object.assign(r.pack[0], { s: 10, x: 0, v: 0 })
  r.crash(r.pack[0], -1)
  for (let i = 0; i < 87 && !r.you.fall; i++) drive(r, 1, { gas: true })
  assert.equal(r.lastContact, 'Fallen bike')
  assert.ok(r.you.fall && r.pack.some((b) => b.fall))
  assert.ok(r.field.world.bodies.len() >= 32)
  const old = r.field
  r.start()
  assert.notEqual(old, r.field)
  assert.equal(r.field.world.bodies.len(), 0)
  assert.equal(r.falls, 0)
  r.dispose()
})
