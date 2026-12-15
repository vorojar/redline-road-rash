import { Vector3 as V } from 'three'
import { grade, heading } from './track.ts'

// A road-space frame is shared by the ragdoll and the bike. Minus Z is forward.
// The solver advances with the simulation, independently of rendering cadence.
type Joint = { pos: V; prev: V; radius: number; invMass: number }
type Link = { a: Joint; b: Joint; length: number; stiffness: number; slack: number }
export const STEP = 1 / 120
export const RECOVERY = 2.6
export class Tumble {
  age = 0
  s: number
  x: number
  side: number
  speed: number
  turn: number
  vx: number
  spin = 0
  slide = 0
  rock = 0
  vy = 1.4
  bikeHeight = 0
  joints: Joint[] = []
  links: Link[] = []
  origin: number
  constructor(station: number, x: number, speed: number, side: number, tilt: number, yaw: number) {
    this.s = station
    this.x = x
    this.origin = station
    this.side = side
    this.rock = tilt
    this.turn = yaw
    this.speed = Math.min(17, speed * 0.59)
    this.vx = side * 3.25
    const joint = (dx: number, y: number, z: number, radius: number, mass: number) => {
      const pos = new V(dx, y, z)
        .applyAxisAngle(new V(0, 0, 1), tilt)
        .applyAxisAngle(new V(0, 1, 0), -yaw)
      pos.x += x
      // Angular impulse about the hips, with stronger forward rotation at high speed.
      const spin = Math.min(8.3, 2 + speed * 0.21)
      const vel = new V(
        side * (4.3 + (y - 0.95) * 2.8) + dx,
        3.12 + (z - 0.12) * spin - side * dx * 2.8,
        -Math.min(22, speed * 0.74) - (y - 0.95) * spin,
      )
      const j = { pos, prev: pos.clone().addScaledVector(vel, -STEP), radius, invMass: 1 / mass }
      this.joints.push(j)
      return j
    }
    // pelvis, shoulders, helmet, followed by two sets of arm and leg joints.
    joint(0, 0.95, 0.29, 0.18, 7)
    joint(0, 1.29, -0.1, 0.19, 8)
    joint(0, 1.49, -0.2, 0.174, 4)
    for (const k of [-1, 1]) {
      joint(k * 0.21, 1.29, -0.1, 0.096, 2.5)
      joint(k * 0.4, 1.08, 0.01, 0.086, 1.25)
      joint(k * 0.32, 1.23, -0.28, 0.088, 0.82)
      joint(k * 0.14, 0.94, 0.29, 0.129, 3)
      joint(k * 0.29, 0.68, -0.014, 0.116, 2.5)
      joint(k * 0.32, 0.42, 0.29, 0.115, 1.6)
    }
    const tie = (i: number, j: number, stiffness = 1, slack = 0, length?: number) => {
      const a = this.joints[i],
        b = this.joints[j]
      this.links.push({ a, b, length: length ?? a.pos.distanceTo(b.pos), stiffness, slack })
    }
    tie(0, 1)
    tie(1, 2)
    tie(0, 2, 0.88, 0.04)
    tie(3, 9)
    tie(6, 12)
    for (const a of [3, 9]) {
      tie(1, a)
      tie(0, a)
      tie(2, a, 0.9, 0.028)
      tie(a, a + 1, 1, 0, 0.312)
      tie(a + 1, a + 2, 1, 0, 0.281)
      tie(a, a + 2, 0.24, 0.094, 0.48)
      tie(0, a + 3)
      tie(1, a + 3)
      tie(a, a + 3)
      tie(a, a === 3 ? 12 : 6)
      tie(a + 3, a + 4, 1, 0, 0.43)
      tie(a + 4, a + 5, 1, 0, 0.42)
      tie(a + 3, a + 5, 0.33, 0.082, 0.71)
      tie(1, a + 4, 0.25, 0.13, 0.74)
      tie(1, a + 1, 0.22, 0.09, 0.39)
    }
    tie(7, 13, 0.27, 0.23, 0.57)
    tie(8, 14, 0.22, 0.36, 0.56)
  }
  get riderS() {
    return this.origin - this.joints[0].pos.z
  }
  get riderX() {
    return this.joints[0].pos.x
  }
  advance() {
    const dt = STEP
    this.age += dt
    const old = this.s
    this.s += this.speed * dt
    this.speed = Math.max(0, this.speed - (8.4 + grade(this.s) * 9.81) * dt)
    this.x += this.vx * dt
    const limit = 5.13 - 1.16 * Math.abs(Math.sin(this.turn)) - 0.27 * Math.abs(Math.sin(this.rock))
    if (Math.abs(this.x) > limit) {
      this.x = Math.sign(this.x) * limit
      if (this.vx * this.x > 0) this.vx *= -0.35
    }
    this.vx *= Math.exp(-2.3 * dt)
    this.turn += this.side * (this.speed * 0.12) * dt - (heading(this.s) - heading(old))
    this.spin += this.speed * dt
    this.rock += (-this.side * 1.31 - this.rock) * (1 - Math.exp(-6 * dt))
    this.vy -= 9.81 * dt
    this.bikeHeight += this.vy * dt
    if (this.bikeHeight < 0) {
      this.vy *= -0.22
      this.bikeHeight = 0
    }
    this.slide += this.speed * dt
    const delta = new V()
    for (const j of this.joints) {
      delta.subVectors(j.pos, j.prev).multiplyScalar(0.997)
      j.prev.copy(j.pos)
      j.pos.add(delta)
      j.pos.y -= 9.81 * dt * dt
    }
    // Brace with the wrists and bring the torso up as the slide dies out.
    if (this.age > 1.98) {
      const reach = Math.min(1, (this.age - 1.98) / 0.41)
      for (const [i, height] of [
        [0, 0.28],
        [1, 0.61],
        [2, 0.83],
        [5, 0.09],
        [11, 0.09],
      ]) {
        const j = this.joints[i]
        j.pos.y += (height - j.pos.y) * 0.024 * reach
        j.prev.y += (j.pos.y - j.prev.y) * 0.15 * reach
      }
    }
    for (let i = 0; i < 9; i++) {
      for (const { a, b, length, stiffness, slack } of this.links) {
        delta.subVectors(b.pos, a.pos)
        const d = delta.length()
        if (d < 1e-7 || Math.abs(d - length) < slack) continue
        delta.multiplyScalar(
          (stiffness * (d - length - Math.sign(d - length) * slack)) / ((a.invMass + b.invMass) * d),
        )
        a.pos.addScaledVector(delta, a.invMass)
        b.pos.addScaledVector(delta, -b.invMass)
      }
      for (const j of this.joints) {
        const p = j.pos,
          prev = j.prev
        if (Math.abs(p.x) > 5.37 - j.radius) {
          const vx = p.x - prev.x
          p.x = Math.sign(p.x) * (5.37 - j.radius)
          prev.x = p.x + vx * 0.28
        }
        if (p.y < j.radius) {
          const dy = p.y - prev.y
          p.y = j.radius
          if (dy < 0) prev.y = p.y + dy * 0.25
          // Tangential friction removes energy only while touching the road.
          const loss = Math.min(0.23, 0.008 + Math.abs(dy) * 1.3)
          prev.x += (p.x - prev.x) * loss
          prev.z += (p.z - prev.z) * loss
        }
      }
    }
  }
}
