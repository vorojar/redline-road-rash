import { Tumble, STEP, RECOVERY } from '../src/tumble.ts'
import assert from 'node:assert/strict'
import test from 'node:test'

test('high-speed fall rotates the rider, keeps joints above the road, then settles and braces', () => {
  for (const side of [-1, 1]) {
    const f = new Tumble(50, -4.94 * side, 36, side, 0, -side * 0.34)
    let inverted = false,
      rested = false
    for (let i = 0; i < Math.round(RECOVERY / STEP); i++) {
      f.advance()
      const [hips, , head] = f.joints
      if (head.pos.y < hips.pos.y - 0.35) inverted = true
      if (f.age > 1.5 && head.pos.y < 0.3) rested = true
      for (const { pos, radius } of f.joints) {
        assert.ok(pos.y >= radius && Math.abs(pos.x) <= 5.37 - radius + 0.00001)
      }
      for (const { a, b, length, stiffness } of f.links) {
        if (stiffness === 1) assert.ok(Math.abs(a.pos.distanceTo(b.pos) - length) < 0.055)
      }
      assert.ok(Math.abs(f.x) < 5.2)
    }
    assert.ok(inverted && rested)
    assert.ok(f.joints[2].pos.y > 0.6)
    assert.ok(f.riderS - f.s > 2 && f.slide > 8)
    assert.equal(f.speed, 0)
  }
})
