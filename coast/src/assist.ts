import { machines } from './lineup.ts'
import { pace, coastDrag } from './powertrain.ts'
import type { Bike, Controls, Sprint } from './race.ts'
import { curvature, heading, grade } from './track.ts'
const { abs, sign, min, max, atan, atan2, exp, sin, cos } = Math
const clamp = (v: number, limit: number) => max(-limit, min(limit, v))
const blend = (v: number, t: number, k: number, dt: number) => v + (t - v) * (1 - exp(-k * dt))

// Steering now requests lateral travel. The player owns the chosen line,
// while the road tangent and the speed planner handle each bend.
export function assistedRide(r: Sprint, c: Controls, dt: number) {
  const b = r.you
  const curve = curvature(b.s)
  const gas = c.gas && !c.brake
  const boost = gas && c.boost && !b.guard && b.stun <= 0 && r.fuel > 0
  const target = c.brake ? 0 : pace(b.s, b.v, boost) - (b.guard ? 1 : 0)
  // Bend assist can limit speed while coasting, but never open the throttle.
  const limit = (target - b.v) * 3.2
  const power = b.s > 191 ? (boost ? 23 : 14) : boost ? 17 : 9.9
  const drive = gas ? power * machines[b.model].power : min(0, -coastDrag(b.v) - 9.81 * grade(b.s))
  const requested = c.brake ? -22 : max(-22, min(limit, drive))
  const previousSpeed = b.v
  b.v = max(0, b.v + requested * dt)
  const acceleration = (b.v - previousSpeed) / dt
  b.braking = b.v > 0 && (c.brake || (limit < -2 && limit <= drive))
  b.steer = blend(b.steer, c.steer, 17 * machines[b.model].steering, dt)
  b.slide = blend(b.slide, c.drift && b.v > 8 ? 1 : 0, 10, dt)
  const speed = min(1, b.v / 5)
  let lateral = b.steer * (5.6 + 1.4 * b.slide)
  const steering = abs(c.steer) >= 0.12
  if (!steering) {
    const rival = r.nearest
    if (rival) {
      const dx = rival.x - b.x
      lateral += clamp((dx - sign(dx) * 1.03) * 7, 2.8)
      // Match a nearby opponent briefly to keep a second strike in reach.
      if (gas && !boost && !rival.hit && abs(rival.v - b.v) < 5)
        b.v = blend(b.v, rival.v + clamp((rival.s - b.s) * 4.8, 4), 6, dt)
    }
  }
  let left = -4.15,
    right = 4.15
  // Explicit steering takes priority over lane guidance, including into traffic.
  // Keep the road edge buffer so a short lane change never turns into a wall ride.
  r.hazard = ''
  for (const car of r.cars) {
    const gap = car.s - b.s
    if (gap > -4.8 && gap < max(9, (b.v - car.v) * 0.79 + 4)) {
      if (steering) {
        const eta = gap / max(1, b.v - car.v)
        if (eta > 0 && eta < 0.85 && abs(car.x - clamp(b.x + lateral * eta, 4.15)) < 1.53)
          r.hazard = car.reverse ? 'Oncoming traffic' : 'Slow traffic'
        continue
      }
      if (car.x < 0) left = max(left, car.x + 2.02)
      else right = min(right, car.x - 2.02)
    }
  }
  for (const o of r.pack) {
    if (o.fall) {
      if (steering) continue
      for (const [s, x] of [
        [o.fall.s, o.fall.x],
        [o.fall.riderS, o.fall.riderX],
      ]) {
        if (s - b.s < -2.5 || s - b.s > max(6, b.v * 0.54) || abs(x - b.x) > 2) continue
        lateral += b.x < x ? -4.8 : 4.8
      }
    } else if (abs(o.s - b.s) < 3.4 && abs(o.x - b.x) < 1.01) {
      const dx = b.x - o.x
      lateral += sign(dx || 1) * (1.01 - abs(dx)) * 13
    }
  }
  // A glancing blow deflects the wheels before steering authority returns.
  if (b.stun > 0 && abs(b.shove) > 0) lateral *= max(0, 1 - b.stun * 4)
  const sideways =
    clamp(max((left - b.x) * 7, min((right - b.x) * 7, lateral + b.shove * 0.62)), 6.4) * speed
  const angle = heading(b.s + b.v * dt * 0.5)
  const v = b.v * (1 - b.x * curve)
  b.course = angle + atan2(sideways, max(7, v))
  b.slip = blend(b.slip, b.slide * b.steer * 0.24, 9, dt)
  b.rate = curve * b.v
  b.tilt = blend(b.tilt, clamp(-atan((curve * b.v * b.v) / 14) - sideways * 0.084, 0.82), 10, dt)
  b.pitch = blend(b.pitch, clamp(-acceleration * 0.0033, 0.061), 10, dt)
  b.compression = blend(b.compression, -acceleration * 0.0015, 12, dt)
  b.fork = curve * 1.58 + sideways * 0.014
  return {
    boost,
    velocity: {
      x: v * sin(angle) + sideways * cos(angle),
      z: -v * cos(angle) + sideways * sin(angle),
    },
  }
}
