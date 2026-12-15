import { machines } from './lineup.ts'
import { topSpeed, boostSpeed, coastDrag } from './powertrain.ts'
import type { Bike, Controls } from './race.ts'
import { grade } from './track.ts'
import { wrap } from './road.ts'
const { abs, cos, sin, min, max } = Math
const follow = (from: number, to: number, k: number, dt: number) =>
  from + (to - from) * (1 - Math.exp(-dt * k))
const approach = (from: number, to: number, step: number) => from + max(-step, min(step, to - from))
export const wheelbase = 1.58
export const GRIP = 15
// Single-track model. Travel heading integrates lateral tyre force, not road
// heading. The fork can turn past the grip limit and the rear then steps out.
export function ride(p: Bike, c: Controls, boost: boolean, dt: number) {
  const speed = abs(p.v)
  const steer = max(-1, min(1, c.steer))
  const reversing = c.brake && !c.gas && p.v < 0.14
  p.reverseHold = reversing ? p.reverseHold + dt : 0
  p.braking = c.brake && p.v > 0.1
  const reverse = p.reverseHold > 0.36
  const drive = c.brake
    ? reverse
      ? -5
      : p.v > 0
        ? -18
        : 0
    : c.gas
      ? p.v < 0
        ? 13
        : (p.s > 200 ? 13.6 * (1 - (p.v / topSpeed) ** 3) : 10.2 * (1 - (p.v / 44) ** 2)) +
          (boost ? 12 : 0)
      : 0
  const slope = -9.81 * grade(p.s) * cos(p.yaw)
  const resistance =
    (p.guard ? 2 : 0) + abs(p.steer) * 0.67 + (c.gas || c.brake ? 0 : coastDrag(speed))
  const prev = p.v
  p.v = approach(
    p.v + (drive * (c.gas && !c.brake ? machines[p.model].power : 1) + slope) * dt,
    0,
    resistance * dt,
  )
  if (c.brake && !reverse && p.v < 0.14) p.v = 0
  p.v = Math.max(-4.3, Math.min(boostSpeed, p.v))
  const accel = (p.v - prev) / dt
  p.steer = follow(p.steer, steer, steer ? 11 * machines[p.model].steering : 14, dt)
  const sliding = !!c.drift && speed > 7.2 && p.v > 0
  p.slide = follow(p.slide, sliding ? 1 : 0, sliding ? 9 : 5, dt)
  p.v = approach(p.v, 0, p.slide * 5.4 * dt)
  // Rider weight over the inside tyre takes a little load off the steering.
  const transfer = p.posture.hang * p.steer
  const steerLimit = Math.atan((wheelbase * (GRIP + 1.6)) / max(43, speed * speed))
  p.fork = p.steer * (steerLimit + 0.045 * p.slide)
  const load = min(1, abs(accel) / (p.braking ? 21 : 28))
  const traction =
    GRIP *
    Math.sqrt(1 - load * load) *
    (p.stun ? 0.45 : 1) *
    (1 - 0.27 * p.slide) *
    (1 + 0.034 * transfer)
  const requested = (p.v * Math.tan(p.fork)) / wheelbase + p.slip * p.slide * 0.53
  const rateLimit = traction / max(1, speed)
  p.rate = follow(p.rate, max(-rateLimit, min(rateLimit, requested)), 12, dt)
  p.course = wrap(p.course + p.rate * dt)
  // Integrate rear yaw separately. Counter-steering arrests the skid. Once
  // grip returns, the fork follows travel again instead of snapping straight.
  const excess = max(-0.24, min(0.24, requested - p.rate))
  const spin = p.steer * p.slide * (1.75 + speed * 0.054) + excess * 1.6
  p.slip = follow(p.slip, spin / (8 - 3.4 * p.slide), 8 - 3.4 * p.slide, dt)
  p.unstable = approach(
    p.unstable,
    abs(p.slip) > 0.54 && speed > 16 ? 1 : 0,
    dt * (abs(p.slip) > 0.54 ? 1 : 2.1),
  )
  p.tilt = follow(p.tilt, -Math.atan((p.rate * p.v) / 12.4) + p.shove * 0.027, 9, dt)
  p.pitch = follow(p.pitch, max(-0.056, min(0.081, -accel * 0.0048)) * min(1, speed / 3), 9, dt)
  p.compression = follow(p.compression, max(-0.022, min(0.031, -accel * 0.0018)), 13, dt)
  const lateral = p.shove
  return {
    x: p.v * sin(p.course) + lateral * cos(p.course),
    z: -p.v * cos(p.course) + lateral * sin(p.course),
  }
}
