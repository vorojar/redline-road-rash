import { Sprint } from '../src/race.ts'
import { animate, pose } from '../src/motion.ts'
import { Circuit } from '../src/physics.ts'
import { elevation, locate } from '../src/road.ts'
import { Tumble, STEP, RECOVERY } from '../src/tumble.ts'
import assert from 'node:assert/strict'
import test from 'node:test'

test('high-speed fall rotates the rider, keeps joints above the road, then settles and braces', () => {
  for (const side of [-1, 1]) {
    const field = new Circuit(200)
    const rider = new Sprint(true, 200).you
    rider.v = 36
    for (let i = 0; i < 90; i++) animate(rider, STEP)
    const f = new Tumble(field, 50, -4.94 * side, 36, side, 0, -side * 0.34, pose(rider, 1, false))
    let inverted = false,
      rested = false
    for (let i = 0; i < Math.round(RECOVERY / STEP); i++) {
      field.step()
      f.advance()
      const floor = elevation(f.riderS)
      const [hips, , head] = f.joints
      if (head.pos.y < hips.pos.y - 0.35) inverted = true
      if (f.age > 1.5 && head.pos.y - floor < 0.62) rested = true
      for (const { pos, radius } of f.joints) {
        assert.ok(pos.y - floor >= radius - 0.01001)
        const { x } = locate(pos, f.riderS)
        assert.ok(x > -6.5 && x < 7.25)
      }
      for (const { a, b, length, stiffness } of f.links) {
        if (stiffness === 1) assert.ok(Math.abs(a.pos.distanceTo(b.pos) - length) < 0.055)
      }
      assert.ok(Math.abs(f.x) < 7.25)
    }
    assert.ok(inverted && rested)
    assert.ok(f.joints[2].pos.y - elevation(f.riderS) > 0.6)
    assert.ok(f.riderS - f.s > 2 && f.slide > 6)
    assert.ok(f.speed < 0.05)
    f.dispose()
    assert.equal(field.world.bodies.len(), 0)
    field.dispose()
  }
})
