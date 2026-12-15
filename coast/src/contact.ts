import { Euler, Quaternion, Vector3 as V, Line3 } from 'three'
import type { Bike } from './race.ts'
import { pose, bend } from './motion.ts'
import { at, grade, heading, elevation } from './road.ts'
import { floorHeight } from './physics.ts'

export function rideHeight(b: Bike, s: number, roll: number) {
  const curb = floorHeight(s, b.x) - elevation(s)
  const bounce = 0.003 * Math.sin(s * 3.8) - b.compression * 0.52
  return { curb, bounce, height: 0.105 * (1 - Math.cos(roll)) + bounce + curb }
}

export function riderFrame(b: Bike) {
  const q = new Quaternion().setFromEuler(new Euler(Math.atan(grade(b.s)), -heading(b.s), 0, 'YXZ'))
  const origin = at(b.s, b.x).add(new V(0, rideHeight(b, b.s, b.tilt).height, 0).applyQuaternion(q))
  q.multiply(new Quaternion().setFromEuler(new Euler(-b.pitch, -b.yaw, b.tilt, 'YXZ')))
  return {
    world: (v: V) => v.clone().applyQuaternion(q).add(origin),
    local: (v: V) => v.clone().sub(origin).applyQuaternion(q.clone().invert()),
  }
}

// Transform the striker into the defender's skeleton space. All radii are metres.
export function strikeContact(b: Bike, target: Bike, time: number) {
  const from = riderFrame(b),
    to = riderFrame(target)
  const victim = pose(target, time, false)
  const near = victim.limb(-b.side)
  const elbow = bend(near.start, near.hand, 0.312, 0.281, near.armPole)
  const knee = bend(near.thigh, near.foot, 0.43, 0.42, near.kneePole)
  const aim = b.kick ? near.thigh.clone().lerp(knee, 0.36) : near.start.clone().lerp(elbow, 0.16)
  b.aim = from.local(to.world(aim))
  if (b.swing > 0.34 || b.swing < 0.18) return
  const l = pose(b, time, false).limb(b.side)
  const joint = bend(l.start, l.hand, 0.312, 0.281, l.armPole)
  const tip = b.kick
    ? l.foot
    : l.hand.clone().addScaledVector(l.hand.clone().sub(joint).normalize(), 0.055)
  const center = to.local(from.world(tip))
  const radius = b.kick ? 0.115 : 0.084
  function touch(a: V, d: V, r: number, zone: 'head' | 'upper' | 'lower') {
    const p = new Line3(a, d).closestPointToPoint(center, true, new V())
    if (center.distanceToSquared(p) > (r + radius) ** 2) return
    return { zone, point: to.world(p.lerp(center, r / (r + radius))) }
  }
  const helmet = victim.neck.clone().lerp(victim.head, 0.48)
  return (
    touch(near.hand, elbow, 0.088, 'upper') ??
    touch(helmet, helmet, 0.153, 'head') ??
    touch(near.start, elbow, 0.108, 'upper') ??
    touch(near.start, victim.shoulders, 0.125, 'upper') ??
    touch(near.thigh, knee, 0.125, 'lower') ??
    touch(victim.shoulders, victim.hips, 0.176, 'upper')
  )
}
