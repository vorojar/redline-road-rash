import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Sprint, STEP } from '../src/race.ts'
import { pose, bend, animate } from '../src/motion.ts'

function frame(b, time = 0) {
  for (let i = 0; i < 60; i++) animate(b, STEP)
  return pose(b, time, false)
}
test('start foot lifts to the peg, then reverse alternates the two feet', () => {
  const b = new Sprint().you
  const idle = frame(b)
  assert.ok(idle.limb(-1).foot.y < 0.15 && idle.limb(1).foot.y > 0.4)
  b.v = 28
  const rolling = frame(b)
  assert.ok(rolling.limb(-1).foot.y > 0.44 && rolling.shoulders.y < idle.shoulders.y - 0.12)
  b.v = -2
  frame(b)
  b.posture.step = 0.25
  const left = pose(b, 0, false)
  b.posture.step = 0.75
  const right = pose(b, 0, false)
  assert.ok(
    left.limb(-1).foot.y < right.limb(-1).foot.y - 0.07 &&
      left.limb(1).foot.y > right.limb(1).foot.y + 0.07,
  )
})
test('lean offsets hips and counter-rotates helmet, elbow and knee lengths remain fixed', () => {
  for (const k of [-1, 1]) {
    const b = new Sprint().you
    Object.assign(b, { tilt: -k * 0.82, steer: k, fork: k * 0.08, v: 22 })
    const sample = frame(b)
    assert.ok(sample.hips.x * k > 0.1 && (sample.head.x - sample.neck.x) * k < 0)
    for (const side of [-1, 1]) {
      const l = sample.limb(side)
      const elbow = bend(l.start, l.hand, 0.312, 0.281, l.armPole)
      const knee = bend(l.thigh, l.foot, 0.43, 0.42, l.kneePole)
      for (const [a, d, len] of [
        [l.start, elbow, 0.312],
        [elbow, l.hand, 0.281],
        [l.thigh, knee, 0.43],
        [knee, l.foot, 0.42],
      ]) {
        assert.ok(Math.abs(a.distanceTo(d) - len) < 1e-6)
      }
    }
  }
})
test('swing peaks on the contact tick, hand returns to the clip-on and guard lifts it again', () => {
  const b = new Sprint().you
  Object.assign(b, { v: 28, side: 1, guardSide: 1 })
  const neutral = frame(b).limb(1).hand
  b.swing = 0.276
  const strike = pose(b, 0, false)
  assert.ok(strike.limb(1).hand.x > neutral.x + 0.45 && strike.extension > 0.99)
  b.swing = 0
  assert.ok(pose(b, 0, false).limb(1).hand.distanceTo(neutral) < 1e-4)
  b.guard = 0.2
  assert.ok(frame(b).limb(1).hand.y > neutral.y + 0.07)
})
