import type R from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { at, heading, locate, wrap, elevation } from './road.ts'
import {
  LENGTH,
  inTown,
  junction,
  shopOffset,
  shops,
  palmSites,
  planters,
  coastPalms,
} from './layout.ts'
import type { Bike } from './race.ts'

// Only an active race needs the WASM solver. Let the garage render first.
export let engine: typeof R
export async function loadPhysics() {
  const { default: rapier } = await import('@dimforge/rapier3d-compat')
  await rapier.init()
  engine = rapier
}
if (typeof window === 'undefined') await loadPhysics()
export const STEP = 1 / 120
export const yawRotation = (yaw: number) => ({
  x: 0,
  y: -Math.sin(yaw / 2),
  z: 0,
  w: Math.cos(yaw / 2),
})
export type Car = { s: number; x: number; v: number; yaw?: number; reverse?: boolean }
type Sedan = { body: R.RigidBody; lane: number; cruise: number; before: Vector3; drift: Vector3 }
type ColliderInfo = { kind: string; owner?: Bike; car?: Car }
type Entry = { body: R.RigidBody; shape: R.Collider; before: Vector3 }
export type Hit = {
  b: Bike
  kind: string
  side: number
  hard: boolean
  loss: number
  velocity: Vector3
  point?: Vector3
  traffic?: string
}
const ground = 1,
  obstacle = 2,
  rolling = 4
const groups = (membership: number, filter: number) => (membership << 16) | filter
export const floorHeight = (s: number, x: number) =>
  elevation(s) + (inTown(s) && x > 5.8 && Math.abs(s - junction) > 3.5 ? 0.12 : 0)
export class Circuit {
  world = new engine.World({ x: 0, y: -9.81, z: 0 })
  private info = new Map<number, ColliderInfo>()
  private live = new Map<Bike, Entry>()
  private traffic = new Map<Car, Sedan>()
  private events = new engine.EventQueue(true)
  private unused = Array.from({ length: 8 }, (_, i) => 1 << (3 + i))
  constructor(distance = LENGTH) {
    const w = this.world
    w.timestep = STEP
    w.maxCcdSubsteps = 4
    const wall = (
      p: Vector3,
      rotation: number,
      width: number,
      height: number,
      depth: number,
      kind: string,
    ) => {
      const c = w.createCollider(
        engine.ColliderDesc.cuboid(width / 2, height / 2, depth / 2)
          .setTranslation(p.x, p.y + height / 2 - 0.3, p.z)
          .setRotation(yawRotation(rotation))
          .setCollisionGroups(groups(obstacle, 0xffff))
          .setFriction(0.29)
          .setRestitution(0.17),
      )
      this.info.set(c.handle, { kind })
    }
    const section = (s: number, x: number, kind: string, span = 1) => {
      const a = at(s, x),
        b = at(s + span, x),
        dir = b.clone().sub(a)
      wall(a.lerp(b, 0.5), Math.atan2(dir.x, -dir.z), 0.18, 1.14, dir.length() + 0.05, kind)
    }
    const points: number[] = [],
      indices: number[] = []
    for (let s = -21; s <= distance + 100; s++) {
      const i = points.length / 3
      for (const x of [-10, 0, 6, 24]) points.push(...at(s, x).toArray())
      if (s > -21) for (let j = i; j < i + 3; j++) indices.push(j - 4, j - 3, j, j, j - 3, j + 1)
      if (s >= 300 && !inTown(s - (s % 4)) && !inTown(s - (s % 4) + 3)) {
        if (s % 4 === 0) for (const side of [-1, 1]) section(s, side * 5.68, 'Guardrail', 4)
        continue
      }
      section(s, -5.68, 'Guardrail')
      if (s % 4 === 0) {
        const a = at(s, -6.47),
          b = at(s + 4, -6.47),
          d = b.clone().sub(a)
        wall(a.lerp(b, 0.5), Math.atan2(d.x, -d.z), 0.55, 2.15, d.length() + 0.2, 'Coastal rocks')
        if (!inTown(s + 2)) wall(at(s + 2, 7.87), heading(s + 2), 2.3, 4.9, 4.6, 'Cliff')
      }
      if (!inTown(s)) section(s, 5.68, 'Guardrail')
      else if (s % 3 === 0 && Math.abs(s + 0.5 - junction) >= 3.5)
        wall(at(s + 0.5, 5.85), heading(s), 0.2, 1.31, 0.2, 'Bollard')
    }
    w.createCollider(
      engine.ColliderDesc.trimesh(new Float32Array(points), new Uint32Array(indices))
        .setCollisionGroups(groups(ground, 0xfff8))
        .setFriction(0.88)
        .setRestitution(0.1),
    )
    wall(at(-16), 0, 18, 2.6, 0.38, 'Start barrier')
    for (const [s, , width, height] of shops)
      wall(at(s, shopOffset(s) + 3.65), heading(s), 7.3, height, width, 'Storefront')
    for (const s of coastPalms) wall(at(s, -6.55), heading(s), 0.4, 5.4, 0.4, 'Tree')
    wall(at(115, 6.39), heading(115), 0.08, 3.31, 0.08, 'Road sign')
    for (const s of palmSites) wall(at(s, 6.72), heading(s), 0.39, 5.3, 0.39, 'Tree')
    for (const dir of [-1, 1])
      wall(
        at(junction, 15.12).add(at(junction + dir * 3.35).sub(at(junction))),
        heading(junction),
        14.4,
        1.51,
        0.35,
        'Marina wall',
      )
    wall(at(junction, 22.78), heading(junction), 1.2, 5, 7.7, 'Pier end')
    for (const s of planters) wall(at(s, 6.53), heading(s), 0.72, 0.91, 1.7, 'Planter')
    for (const side of [-1, 1])
      wall(at(distance, 5.86 * side), heading(distance), 0.22, 6, 0.22, 'Finish arch')
    wall(at(distance, 7.4), heading(distance), 2.96, 1.36, 0.2, 'Finish barrier')
  }
  dispose() {
    this.events.free()
    this.world.free()
  }
  has(b: Bike) {
    return this.live.has(b)
  }
  private upright(b: Bike) {
    const p = at(b.s, b.x, 0.61)
    const body = this.world.createRigidBody(
      engine.RigidBodyDesc.dynamic()
        .setTranslation(p.x, p.y, p.z)
        .enabledTranslations(true, false, true)
        .lockRotations()
        .setGravityScale(0)
        .setCcdEnabled(true),
    )
    const shape = this.world.createCollider(
      engine.ColliderDesc.roundCuboid(0.22, 0.37, 0.875, 0.146)
        .setMass(241)
        .setCollisionGroups(groups(rolling, 0xfffe))
        .setActiveEvents(engine.ActiveEvents.COLLISION_EVENTS)
        .setFriction(0.18)
        .setRestitution(0.12),
      body,
    )
    this.info.set(shape.handle, { kind: 'Rider', owner: b })
    const item = { body, shape, before: new Vector3() }
    this.live.set(b, item)
    return item
  }
  removeBike(b: Bike) {
    const item = this.live.get(b)
    if (!item) return
    this.info.delete(item.shape.handle)
    this.world.removeRigidBody(item.body)
    this.live.delete(b)
  }
  prepare(b: Bike, velocity: { x: number; z: number }) {
    const item = this.live.get(b) ?? this.upright(b)
    const { body, before } = item
    const pos = body.translation()
    body.setTranslation({ x: pos.x, y: floorHeight(b.s, b.x) + 0.61, z: pos.z }, true)
    body.setRotation(yawRotation(b.course + b.slip), true)
    before.set(velocity.x, 0, velocity.z)
    body.setLinvel(before, true)
  }
  // The ambient driver requests a lane and a cruise speed. External
  // impulses and angular momentum survive the step and decay under tyre grip.
  recycleCar(c: Car, station: number) {
    const entry = this.traffic.get(c)!
    this.info.delete(entry.body.collider(0).handle)
    this.world.removeRigidBody(entry.body)
    this.traffic.delete(c)
    c.s = station
    c.x = entry.lane
    c.v = entry.cruise
    c.yaw = 0
  }
  moveCar(c: Car) {
    let car = this.traffic.get(c)
    if (!car) {
      c.reverse = c.v < 0
      const p = at(c.s, c.x, 0.77)
      const body = this.world.createRigidBody(
        engine.RigidBodyDesc.dynamic()
          .setTranslation(p.x, p.y, p.z)
          .setRotation(yawRotation(heading(c.s)))
          .enabledTranslations(true, false, true)
          .enabledRotations(false, true, false)
          .setGravityScale(0)
          .setCcdEnabled(true),
      )
      const shape = this.world.createCollider(
        engine.ColliderDesc.roundCuboid(0.86, 0.59, 1.95, 0.14)
          .setMass(1470)
          .setFriction(0.4)
          .setRestitution(0.1)
          .setCollisionGroups(groups(obstacle, 0xfffc)),
        body,
      )
      this.info.set(shape.handle, { kind: 'Traffic', car: c })
      car = { body, lane: c.x, cruise: c.v, before: new Vector3(), drift: new Vector3() }
      this.traffic.set(c, car)
    }
    const { body, lane, cruise, before, drift } = car
    const pos = body.translation()
    const next = Math.min(LENGTH + 97, Math.max(-19, c.s + cruise * STEP))
    before.subVectors(at(next, c.x + (lane - c.x) * STEP * 1.9), at(c.s, c.x)).divideScalar(STEP)
    before.y = 0
    drift.multiplyScalar(Math.exp(-2.8 * STEP))
    before.add(drift)
    body.setTranslation({ x: pos.x, y: elevation(c.s) + 0.77, z: pos.z }, true)
    const tracking = (heading(c.s) - heading(next)) / STEP
    const speed = body.angvel().y
    body.setAngvel({ x: 0, y: speed + (tracking + (c.yaw ?? 0) * 4.5 - speed) * 0.14, z: 0 }, true)
    body.setLinvel(before, true)
  }
  private readTraffic() {
    for (const [c, { body, before, drift, cruise }] of this.traffic) {
      const v = body.linvel()
      drift.x += v.x - before.x
      drift.z += v.z - before.z
      const p = locate(body.translation(), c.s)
      c.s = p.s
      c.x = p.x
      c.v = cruise + drift.x * Math.sin(heading(c.s)) - drift.z * Math.cos(heading(c.s))
      const q = body.rotation()
      c.yaw = wrap(-2 * Math.atan2(q.y, q.w) - heading(c.s))
    }
  }
  // Every crash gets a private collision bit. Rider joints don't push one
  // another apart, but other bikes and other riders can still hit the wreck.
  allocate() {
    const id = this.unused.pop()
    if (!id) throw Error('No free crash group')
    return id
  }
  debris(body: R.RigidBody, desc: R.ColliderDesc, id: number, kind: string) {
    const shape = this.world.createCollider(desc.setCollisionGroups(groups(id, 0xffff ^ id)), body)
    this.info.set(shape.handle, { kind })
  }
  // Initially the rider straddles the seat. Only turn on contact with
  // their own bike once the limbs have cleared the frame.
  separate(machine: R.RigidBody) {
    for (let i = 0; i < machine.numColliders(); i++)
      machine.collider(i).setCollisionGroups(groups(1 << 11, 0xffff))
  }
  release(id: number, bodies: R.RigidBody[]) {
    for (const body of bodies) {
      for (let i = 0; i < body.numColliders(); i++) this.info.delete(body.collider(i).handle)
      this.world.removeRigidBody(body)
    }
    this.unused.push(id)
  }
  cameraRange(eye: Vector3, target: Vector3) {
    const d = eye.clone().sub(target)
    const hit = this.world.castRay(
      new engine.Ray(target, d.normalize()),
      eye.distanceTo(target),
      true,
      engine.QueryFilterFlags.ONLY_FIXED,
      groups(rolling, obstacle),
    )
    return hit ? Math.max(0.75, hit.timeOfImpact - 0.27) : Infinity
  }
  step() {
    const hits: Hit[] = []
    this.world.step(this.events)
    this.readTraffic()
    for (const [b, { body }] of this.live) {
      const pos = body.translation()
      const p = locate(pos, b.s)
      b.s = p.s
      b.x = p.x
      b.yaw = wrap(b.course + b.slip - heading(b.s))
      b.worldX = pos.x
      b.worldZ = pos.z
    }
    const detect = (handle: number, other: number) => {
      const b = this.info.get(handle)?.owner,
        source = this.info.get(other)
      if (!b || !source || !this.live.has(b)) return
      const { body, before } = this.live.get(b)!
      const after = body.linvel()
      const dx = after.x - before.x,
        dz = after.z - before.z
      const loss = Math.hypot(dx, dz)
      if (loss < 0.48) return
      const side =
        Math.sign(dx * Math.cos(b.course) + dz * Math.sin(b.course)) || -Math.sign(b.x) || 1
      const hard =
        loss > (source.owner ? 5.2 : 6.8) || (source.kind === 'Fallen rider' && Math.abs(b.v) > 13)
      const hit: Hit = {
        b,
        kind: source.kind,
        side,
        hard,
        loss,
        velocity: new Vector3(after.x, 0, after.z),
      }
      if (source.car) {
        const car = source.car
        const front = Math.abs(car.s - b.s) > 2.14 && Math.abs(car.x - b.x) < 1.28
        hit.traffic =
          front && hard ? (car.reverse ? 'Head-on collision' : 'Rear-end collision') : 'Side impact'
        this.world.contactPair(
          this.live.get(b)!.shape,
          this.traffic.get(car)!.body.collider(0),
          (m) => {
            if (m.numSolverContacts() === 0) return
            const contact = m.solverContactPoint(0)
            if (contact) hit.point = new Vector3(contact.x, contact.y, contact.z)
          },
        )
      }
      hits.push(hit)
    }
    this.events.drainCollisionEvents((a, b, started) => {
      if (started) {
        detect(a, b)
        detect(b, a)
      }
    })
    return hits.sort((a, b) => b.loss - a.loss)
  }
}
