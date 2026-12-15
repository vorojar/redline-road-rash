import { bend, type pose } from './motion.ts'
import { Euler, Quaternion, Vector3 as V } from 'three'
import type R from '@dimforge/rapier3d-compat'
import { at, heading, locate, wrap, elevation } from './road.ts'
import { Circuit, STEP, engine } from './physics.ts'
export { STEP }
export const RECOVERY = 2.6
type Joint = { pos: V; radius: number; body: R.RigidBody; invMass: number }
type Link = { a: Joint; b: Joint; length: number; stiffness: number; slack: number }
const origin = { x: 0, y: 0, z: 0 }
const up = new V(0, 1, 0)
export class Tumble {
  age = 0
  s: number
  x: number
  side: number
  speed: number
  turn: number
  spin = 0
  slide = 0
  rock = 0
  bikeHeight = 0
  joints: Joint[] = []
  links: Link[] = []
  origin: number
  riderS: number
  riderX: number
  rotation = new Quaternion()
  position = new V()
  private id: number
  private machine: R.RigidBody
  private field: Circuit
  constructor(
    field: Circuit,
    station: number,
    x: number,
    speed: number,
    side: number,
    tilt: number,
    yaw: number,
    initial: ReturnType<typeof pose>,
    exitVelocity?: V,
  ) {
    this.field = field
    this.id = field.allocate()
    this.s = this.riderS = this.origin = station
    this.x = this.riderX = x
    this.side = side
    this.turn = yaw
    this.speed = Math.abs(speed)
    const road = at(station, x)
    const angle = heading(station) + yaw
    const rot = new Quaternion().setFromEuler(new Euler(0, -angle, tilt, 'YXZ'))
    this.rotation.copy(rot)
    this.position.copy(road)
    const inertial = new V(
      0,
      0,
      -Math.sign(speed) * Math.min(24, Math.abs(speed) * 0.76),
    ).applyAxisAngle(up, -angle)
    const away = new V(side, 0, 0).applyAxisAngle(up, -heading(station))
    // Carry the solver's post-contact tangent into the wreck. The rider keeps
    // part of the incident momentum, particularly on a frontal impact.
    if (exitVelocity) inertial.lerp(exitVelocity.clone().clampLength(0, 26), 0.74)
    const v = (exitVelocity ?? inertial)
      .clone()
      .clampLength(0, 26)
      .multiplyScalar(0.73)
      .addScaledVector(away, 2.05)
    const center = road.clone().add(new V(0, 0.61, 0).applyQuaternion(rot))
    const angular = new V(-0.7, side * 2.14, -side * 4.7).applyAxisAngle(up, -angle)
    const frame = field.world.createRigidBody(
      engine.RigidBodyDesc.dynamic()
        .setTranslation(center.x, center.y + 0.045, center.z)
        .setRotation(rot)
        .setLinvel(v.x, 1.35, v.z)
        .setAngvel(angular)
        .setAngularDamping(0.82)
        .setLinearDamping(0.38)
        .setCcdEnabled(true),
    )
    this.machine = frame
    const part = (d: R.ColliderDesc, mass: number) =>
      field.debris(
        frame,
        d.setMass(mass).setFriction(0.82).setRestitution(0.18),
        this.id,
        'Fallen bike',
      )
    part(engine.ColliderDesc.roundCuboid(0.19, 0.232, 0.615, 0.073), 124)
    part(engine.ColliderDesc.roundCuboid(0.285, 0.05, 0.12, 0.04).setTranslation(0, 0.57, -0.39), 9)
    for (const z of [-0.79, 0.79])
      part(
        engine.ColliderDesc.cylinder(0.094, 0.339)
          .setTranslation(0, -0.27, z)
          .setRotation({ x: 0, y: 0, z: Math.SQRT1_2, w: Math.SQRT1_2 }),
        16,
      )
    const joint = ({ x: dx, y, z }: V, radius: number, mass: number) => {
      const pos = new V(dx, y, z).applyQuaternion(rot).add(road)
      const spin = Math.min(8.3, 2 + Math.abs(speed) * 0.21)
      const vel = new V(dx, 3.12 + (z - 0.12) * spin - side * dx * 2.8, -(y - 0.95) * spin)
        .applyAxisAngle(up, -angle)
        .add(inertial)
        .addScaledVector(away, 3.1 + (y - 0.95) * 2.1)
      const body = field.world.createRigidBody(
        engine.RigidBodyDesc.dynamic()
          .setTranslation(pos.x, pos.y, pos.z)
          .setLinvel(vel.x, vel.y, vel.z)
          .setLinearDamping(0.49)
          .lockRotations()
          .setCcdEnabled(true),
      )
      field.debris(
        body,
        engine.ColliderDesc.ball(radius).setMass(mass).setRestitution(0.18).setFriction(0.95),
        this.id,
        'Fallen rider',
      )
      this.joints.push({ pos, radius, body, invMass: 1 / mass })
    }
    // pelvis, shoulders, helmet, followed by two sets of arm and leg joints.
    // Seed the simulation from this exact frame, including the bent
    // knee or extended hand. No intermediate reference pose.
    joint(initial.hips, 0.18, 7)
    joint(initial.shoulders, 0.19, 8)
    joint(initial.neck.clone().lerp(initial.head, 0.46), 0.163, 4)
    for (const k of [-1, 1]) {
      const { start, hand, armPole, thigh, foot, kneePole } = initial.limb(k)
      joint(start, 0.096, 2.5)
      joint(bend(start, hand, 0.312, 0.281, armPole), 0.086, 1.25)
      joint(hand, 0.088, 0.82)
      joint(thigh, 0.129, 3)
      joint(bend(thigh, foot, 0.43, 0.42, kneePole), 0.116, 2.5)
      joint(foot, 0.115, 1.6)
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
    for (const l of this.links) {
      const k = (30000 * l.stiffness) / (l.a.invMass + l.b.invMass)
      const joint = engine.JointData.spring(l.length, k, Math.sqrt(k) * 1.3, origin, origin)
      field.world.createImpulseJoint(joint, l.a.body, l.b.body, true)
    }
  }
  dispose() {
    this.field.release(this.id, [this.machine, ...this.joints.map((j) => j.body)])
  }
  advance() {
    this.age += STEP
    if (this.age >= 0.2 && this.age - STEP < 0.2) this.field.separate(this.machine)
    const frame = this.machine
    this.rotation.copy(frame.rotation())
    this.position.copy(frame.translation()).add(new V(0, -0.61, 0).applyQuaternion(this.rotation))
    const next = locate(this.position, this.s)
    this.s = next.s
    this.x = next.x
    const e = new Euler().setFromQuaternion(this.rotation, 'YXZ')
    this.rock = e.z
    this.turn = wrap(-e.y - heading(this.s))
    this.bikeHeight = this.position.y - elevation(this.s) - 0.32 * Math.abs(Math.sin(this.rock))
    const velocity = frame.linvel()
    this.speed = Math.hypot(velocity.x, velocity.z)
    this.slide += this.speed * STEP
    this.spin += this.speed * STEP
    for (const j of this.joints) j.pos.copy(j.body.translation())
    const hip = this.joints[0].pos
    const rider = locate(hip, this.riderS)
    this.riderS = rider.s
    this.riderX = rider.x
    // Springs carry collision impulses. Project residual stretch out of the
    // render skeleton, so even a severe secondary impact cannot pull a seam apart.
    const delta = new V()
    for (let i = 0; i < 8; i++) {
      for (const { a, b, length, stiffness, slack } of this.links) {
        delta.subVectors(b.pos, a.pos)
        const d = delta.length()
        if (d < 1e-7 || Math.abs(d - length) < slack) continue
        delta.multiplyScalar(
          (stiffness * (d - length - Math.sign(d - length) * slack)) /
            ((a.invMass + b.invMass) * d),
        )
        a.pos.addScaledVector(delta, a.invMass)
        b.pos.addScaledVector(delta, -b.invMass)
      }
      for (const j of this.joints)
        j.pos.y = Math.max(j.pos.y, elevation(this.riderS) + j.radius - 0.01)
    }
    if (this.age > 1.91) {
      for (const [i, height] of [
        [0, 0.34],
        [1, 0.68],
        [2, 0.92],
        [3, 0.62],
        [9, 0.62],
        [5, 0.16],
        [11, 0.16],
      ]) {
        const j = this.joints[i],
          v = j.body.linvel()
        const error = elevation(this.riderS) + height - j.pos.y
        j.body.applyImpulse(
          { x: 0, y: ((9.81 + error * 172 - v.y * 19) * STEP) / j.invMass, z: 0 },
          true,
        )
      }
    }
  }
}
