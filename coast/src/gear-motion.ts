import { Vector3 as V } from 'three'
import { at, grade, heading, locate } from './road.ts'
import { floorHeight } from './physics.ts'
import { riderFrame } from './contact.ts'
import { pose, carryingSide } from './motion.ts'
import type { Bike } from './race.ts'

export const linkPitch = 0.084
export const links = 10
const gravity = 9.81
const normal = new V(),
  delta = new V(),
  velocity = new V()
const motion = (b: Bike) =>
  new V(Math.sin(b.course), grade(b.s), -Math.cos(b.course)).normalize().multiplyScalar(b.v)

// World-space, fixed-step position-based simulation. Node zero has infinite
// mass and follows the same wrist target as the skinned glove.
export class HangingChain {
  points = Array.from({ length: links + 1 }, () => new V())
  private previous = this.points.map(() => new V())
  private ready = false
  private lastOffset = new V()
  private lastSound = -1
  rattle(clock: number, dt: number) {
    const offset = delta.subVectors(this.points[links], this.points[0])
    const change = offset.distanceTo(this.lastOffset) / dt
    this.lastOffset.copy(offset)
    if (change < 1.35 || clock - this.lastSound < 0.29) return false
    this.lastSound = clock
    return true
  }
  update(b: Bike, clock: number, dt: number, other?: Bike) {
    const frame = riderFrame(b)
    const sample = pose(b, clock, false)
    const anchor = frame.world(sample.limb(sample.side).hand)
    const avoid = [
      frame.world(sample.hips),
      frame.world(sample.shoulders),
      frame.world(new V(0, 0.76, 0.04)),
    ]
    if (other && !other.fall && Math.abs(b.s - other.s) < 2) {
      const otherFrame = riderFrame(other),
        otherPose = pose(other, clock, false)
      avoid.push(
        otherFrame.world(otherPose.shoulders),
        otherFrame.world(otherPose.head),
        otherFrame.world(otherPose.hips),
      )
    }
    this.follow(anchor, b.s, b.x, dt, avoid, motion(b))
  }
  follow(anchor: V, s: number, x: number, dt: number, avoid: V[], initial?: V) {
    const points = this.points
    const yaw = heading(s)
    normal.set(-Math.sin(yaw) * grade(s), 1, Math.cos(yaw) * grade(s)).normalize()
    const road = at(s, x)
    road.y = floorHeight(s, x)
    const limit = road.dot(normal) + 0.067
    const reset = !this.ready || points[0].distanceToSquared(anchor) > 4
    if (reset) {
      const stride = initial ? initial.multiplyScalar(dt) : new V()
      for (let i = 0; i <= links; i++) {
        points[i].copy(anchor)
        points[i].y -= i * linkPitch
        this.previous[i].copy(points[i]).sub(stride)
      }
      this.ready = true
    }
    points[0].copy(anchor)
    for (let i = 1; i <= links; i++) {
      const p = points[i],
        old = this.previous[i]
      velocity.subVectors(p, old)
      // Quadratic air drag acts on world velocity, including forward travel.
      velocity.multiplyScalar(1 / (1 + 0.023 * velocity.length()))
      old.copy(p)
      p.add(velocity)
      p.y -= gravity * dt * dt
    }
    for (let pass = 0; pass < 14; pass++) {
      for (let i = links; i > 0; i--) {
        const p = points[i],
          q = points[i - 1]
        delta.subVectors(p, q)
        const len = delta.length()
        if (len > 1e-7) {
          delta.multiplyScalar((1 - linkPitch / len) * (i === 1 ? 1 : 0.5))
          p.sub(delta)
          if (i > 1) q.add(delta)
        }
        for (const center of avoid) {
          delta.subVectors(p, center)
          if (delta.lengthSq() < 0.285 ** 2) p.copy(center).add(delta.setLength(0.285))
        }
        const below = limit - p.dot(normal)
        if (below > 0) p.addScaledVector(normal, below)
      }
    }
    // Project from the pinned end to remove residual stretch after a fast
    // change in pose. On the ground preserve length in the road tangent.
    for (let i = 1; i <= links; i++) {
      const p = points[i],
        q = points[i - 1]
      delta.subVectors(p, q)
      if (delta.lengthSq() < 1e-12) delta.set(0, -1, 0)
      delta.setLength(linkPitch)
      const minimum = limit - q.dot(normal)
      if (delta.dot(normal) < minimum) {
        delta.projectOnPlane(normal)
        if (delta.lengthSq() < 1e-12) delta.set(1, 0, 0).projectOnPlane(normal)
        delta
          .setLength(Math.sqrt(Math.max(0, linkPitch ** 2 - minimum ** 2)))
          .addScaledVector(normal, minimum)
      }
      p.copy(q).add(delta)
    }
  }
}

// The dropped collectible keeps its release velocity until it bounces.
// Once it settles, the arcade pickup ring replaces the tumbling model.
export class LooseGear {
  position: V
  velocity: V
  at: number
  settled = false
  chain: HangingChain | null
  constructor(b: Bike, time: number) {
    this.at = time
    this.chain = b.gear?.kind === 'chain' ? b.chain : null
    this.position = riderFrame(b).world(pose(b, time, false).limb(carryingSide(b)).hand)
    this.velocity = motion(b)
  }
  advance(item: { s: number; x: number }, dt: number, distance: number) {
    if (this.settled) return
    const p = this.position,
      v = this.velocity
    v.y -= gravity * dt
    v.multiplyScalar(1 / (1 + 0.018 * v.length() * dt))
    p.addScaledVector(v, dt)
    const { s, x } = locate(p, item.s)
    item.s = s
    item.x = x
    const yaw = heading(s)
    if (Math.abs(x) > 4.88) {
      normal.set(Math.cos(yaw), 0, Math.sin(yaw))
      item.x = Math.sign(x) * 4.88
      p.addScaledVector(normal, item.x - x)
      if (x * v.dot(normal) > 0) v.addScaledVector(normal, -1.29 * v.dot(normal))
    }
    const surface = floorHeight(s, item.x) + 0.105
    if (p.y < surface) {
      p.y = surface
      normal.set(-Math.sin(yaw) * grade(s), 1, Math.cos(yaw) * grade(s)).normalize()
      const speed = v.dot(normal)
      if (speed < 0) v.addScaledVector(normal, -1.29 * speed)
      v.multiplyScalar(0.62)
      this.settled = v.length() < 1.9
    }
    this.chain?.follow(p, s, item.x, dt, [])
    if (s >= distance || s < 0) this.settled = true
  }
}
