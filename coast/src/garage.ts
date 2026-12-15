import type { RaceView } from './tape'
import { bikeGear } from './gear-view'
import { pilots, machines, entry } from './lineup'
import { leathers, signature } from './coachwork'
import { pose as samplePose, bend } from './motion'
import * as T from 'three/webgpu'
import type { Assets } from './assets'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { mix, texture, vec3 } from 'three/tsl'
import { helmetFinish } from './racewear'
import { LENGTH } from './layout'
import { rideHeight } from './contact'
import { at, grade, heading, elevation } from './road'
import { clamp, type Bike } from './race'
import { decal, light, shadow, redLight, yellowLight } from './paint'

import { custom, trimCar } from './custom'
import type { Tumble } from './tumble'
const V = T.Vector3
// Short, diffuse lamp spill on the dry road. Keep the actual lamps bright.
const spill = 0.3
const up = new V(0, 1, 0)
const q = new T.Quaternion()
const clamp01 = (n: number) => clamp(n, 0, 1)
function poseRig(rider: T.Object3D) {
  const bones = new Map<string, { joint: T.Bone; rest: T.Quaternion; axis: T.Vector3 }>()
  rider.traverse((n) => {
    if (n instanceof T.Bone)
      bones.set(n.name, {
        joint: n,
        rest: n.quaternion.clone(),
        axis: up.clone().applyQuaternion(n.quaternion),
      })
  })
  function set(name: string, base: T.Vector3, tip: T.Vector3, len: number, roll = 0) {
    const { joint, rest, axis } = bones.get(name)!
    const dir = tip.clone().sub(base)
    joint.position.copy(base)
    joint.scale.y = dir.length() / len
    joint.quaternion.copy(rest).premultiply(q.setFromUnitVectors(axis, dir.normalize()))
    if (roll) joint.quaternion.premultiply(q.setFromAxisAngle(dir, roll))
  }
  const grip = ['L', 'R'].map((k) =>
    rider
      .getObjectByName('GripAxis_' + k)!
      .position.clone()
      .normalize(),
  )
  // A bowed centreline handles the forward tuck; each section twists at
  // its own rate. The shoulders turn first, the belt follows the pelvis.
  function back(base: T.Vector3, top: T.Vector3, twist: number, arch: number) {
    const line = top.clone().sub(base)
    const bow = new V(0, 0, arch).projectOnPlane(line)
    for (const [bone, t, turn] of [
      ['lumbar', 0, 0.24],
      ['thorax', 0.54, 0.66],
      ['spine', 1, 1],
    ] as const) {
      const tangent = line.clone().addScaledVector(bow, 4 * (1 - 2 * t))
      const pivot = base
        .clone()
        .addScaledVector(line, t)
        .addScaledVector(bow, 4 * t * (1 - t))
      const start = pivot.addScaledVector(tangent, -t)
      set(bone, start, start.clone().add(tangent), 0.46, twist * turn)
    }
  }
  // Map the separated rider's constrained joints back to the actual skinned mesh.
  function airborne(f: Tumble) {
    const local = f.joints.map(({ pos: v }) => v.clone().sub(at(f.riderS, f.riderX)))
    const [hips, top, head] = local
    const line = top.clone().sub(hips).normalize()
    const width = local[9].clone().sub(local[3]).projectOnPlane(line).normalize()
    const ref = new V(1, 0, 0).applyQuaternion(q.setFromUnitVectors(up, line))
    const twist = Math.atan2(line.dot(ref.clone().cross(width)), ref.dot(width))
    set('hips', hips, hips.clone().addScaledVector(line, 0.15), 0.15, twist)
    back(hips.clone().addScaledVector(line, 0.085), top, twist, 0)
    const axis = head.clone().sub(top).normalize()
    set(
      'head',
      head.clone().addScaledVector(axis, -0.16),
      head.clone().addScaledVector(axis, 0.19),
      0.37,
      twist,
    )
    for (const i of [3, 9]) {
      const k = i === 3 ? 'L' : 'R'
      set('upper_arm_' + k, local[i], local[i + 1], 0.312)
      for (const name of ['forearm_', 'wrist_mid_', 'wrist_'])
        set(name + k, local[i + 1], local[i + 2], 0.281)
      set('thigh_' + k, local[i + 3], local[i + 4], 0.43)
      set('shin_' + k, local[i + 4], local[i + 5], 0.42)
      const foot = local[i + 5]
      set(
        'boot_' + k,
        foot,
        foot.clone().add(local[i + 4].clone().sub(foot).setLength(0.2)),
        0.2,
        twist,
      )
    }
  }
  return (b: Bike, time: number, finishing: boolean) => {
    if (b.fall) {
      airborne(b.fall)
      return
    }
    const sample = samplePose(b, time, finishing)
    const { hips: hip, shoulders: shoulder, neck, head, look, twist, extension, limb } = sample
    const pelvis = up.clone().lerp(shoulder.clone().sub(hip).normalize(), 0.33).normalize()
    set('hips', hip, hip.clone().addScaledVector(pelvis, 0.15), 0.15, twist * 0.23)
    back(
      hip.clone().add(new V(0, 0.06, -0.04)),
      shoulder,
      twist,
      0.019 + 0.012 * b.posture.crouch + 0.016 * extension,
    )
    set('head', neck, head, 0.37, look)
    for (const k of [-1, 1]) {
      const side = k < 0 ? 'L' : 'R'
      const { start, hand, armPole, thigh, foot, kneePole, gripAxis, holding } = limb(k)
      const elbow = bend(start, hand, 0.312, 0.281, armPole)
      set('upper_arm_' + side, start, elbow, 0.312)
      const dir = hand.clone().sub(elbow).normalize()
      const width = grip[k < 0 ? 0 : 1]
        .clone()
        .applyQuaternion(q.setFromUnitVectors(bones.get('forearm_' + side)!.axis, dir))
        .projectOnPlane(dir)
        .normalize()
      const desired = gripAxis.projectOnPlane(dir).normalize()
      const roll =
        Math.atan2(dir.dot(width.clone().cross(desired)), width.dot(desired)) *
        (holding ? 1 : 1 - extension)
      set('forearm_' + side, elbow, hand, 0.281, roll * 0.2)
      set('wrist_mid_' + side, elbow, hand, 0.281, roll * 0.65)
      set('wrist_' + side, elbow, hand, 0.281, roll)
      const knee = bend(thigh, foot, 0.43, 0.42, kneePole)
      set('thigh_' + side, thigh, knee, 0.43)
      set('shin_' + side, knee, foot, 0.42)
      const kick = b.kick && k === b.side ? extension : 0
      const plant = k < 0 ? b.posture.foot : b.posture.back
      const sole = new V(-k * (kick * 0.85 + 0.065), 1, -0.21 * (1 - plant))
        .normalize()
        .multiplyScalar(0.2)
      set('boot_' + side, foot, foot.clone().add(sole), 0.2, -k * (0.1 + kick * 0.52))
    }
    return sample
  }
}

function outfit(root: T.Object3D, tint: T.Color, team?: { index: number; number: string }) {
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    if (team && o.morphTargetInfluences) {
      o.morphTargetInfluences.fill(0)
      o.morphTargetInfluences[team.index] = 1
    }
    o.castShadow = true
    o.receiveShadow = true
    const m = o.material as T.MeshStandardMaterial
    if (m.name === 'Jacket leather' || m.name === 'Suit limbs') {
      const suit = new T.MeshStandardNodeMaterial()
      const pattern = texture(m.map!)
      const fabric = pattern.rgb.mul(mix(vec3(1), vec3(tint.r, tint.g, tint.b), pattern.a))
      suit.colorNode = fabric
      suit.side = m.side
      suit.normalMap = m.normalMap
      suit.roughnessNode = pattern.r.mul(0.22).add(0.39)
      suit.normalScale.setScalar(1.48)
      suit.metalness = 0.09
      o.material = suit
    } else if (m.name === 'Racing helmet' && team) {
      o.material = helmetFinish(tint, team.number, team.index)
    } else if (m.name === 'Helmet mirror visor') {
      o.material = new T.MeshPhysicalMaterial({
        color: 0x374963,
        metalness: 0.78,
        roughness: 0.1,
        clearcoat: 1,
        iridescence: 0.51,
        iridescenceIOR: 1.48,
        envMapIntensity: 2.1,
      })
    } else if (m.name === 'StreetPaint' || m.name === 'Paint') {
      const paint = new T.MeshPhysicalMaterial()
      T.MeshStandardMaterial.prototype.copy.call(paint, m)
      paint.clearcoat = 0.86
      paint.clearcoatRoughness = 0.16
      paint.color.copy(tint)
      paint.roughness = 0.235
      paint.metalness = 0.48
      if (m.name === 'StreetPaint') {
        // The donor bike's baked green albedo distorts each rider's race colour.
        paint.map = null
        paint.metalnessMap = null
        paint.roughnessMap = null
      }
      o.material = paint
    } else if (m.name === 'Lights') {
      o.material = m.clone()
      o.material.emissiveIntensity = 0.44
    } else if (m.name === 'Glass') {
      o.material = m.clone()
      o.material.transparent = false
      o.material.opacity = 1
      o.material.color.setHex(0x203447)
    } else if (m.name === 'Tail lamp' || m.name === 'Headlight') {
      o.material = new T.MeshBasicMaterial({ color: m.name === 'Headlight' ? 0xffe9be : 0xff2506 })
    }
  })
}

export async function garage(scene: T.Scene, reduced: boolean, assets: Assets, low: boolean) {
  const [person, first] = await Promise.all([
    assets.model('rider'),
    assets.model(machines[0].asset),
  ])
  const motors = [first]
  function group(parent: T.Object3D) {
    const root = new T.Group()
    parent.add(root)
    return root
  }
  // Soft sky bounce grazing the leather and the alloy on the shaded side.
  const bounceLight = new T.PointLight(0xb5d7ff, 3.2, 4.5, 2)
  scene.add(bounceLight)
  const colours = [...pilots.map((p) => p.tint), 0x4ea75d, 0xa880ff, 0x3353ce, 0xc53270]
  const numbers = [...pilots.map((p) => p.number), '24', '53', '68', '94']
  // Start with the player's bike. A rider chosen during the background load
  // is built on demand and reused when the rest of the grid arrives.
  function suit(i: number) {
    const color = colours[i]
    const rider = clone(person),
      index = i % 4,
      tint = new T.Color(color)
    const pose = poseRig(rider)
    outfit(rider, tint, { number: numbers[i], index })
    leathers(rider, tint, numbers[i], index)
    const wind = signature(rider, index, tint)
    return { rider, pose, wind }
  }
  const suits = [suit(0)]
  function pilot(i: number) {
    return (suits[i] ??= suit(i))
  }
  function makeBike(i: number) {
    const color = colours[i]
    const model = i % 3,
      bike = motors[model].clone(),
      tint = new T.Color(color)
    outfit(bike, tint)
    const wheels = ['WheelFront', 'WheelRear'].map((k) => bike.getObjectByName(k)!)
    const lamps = custom(bike, wheels, tint, numbers[i], model)
    return { bike, wheels, lamps }
  }
  const fleet = [makeBike(0)]
  const riders = colours.map((color, i) => {
    const root = group(scene),
      body = group(root),
      doll = group(scene)
    const ragShadow = decal(doll, shadow, 1.65, 1.8, 0.85)
    ragShadow.position.y = 0.025
    const showGear = bikeGear(body, reduced)
    // A single distant silhouette takes the place of the full articulated rig.
    const distant = group(root)
    const dark = new T.MeshStandardMaterial({ color: 0x181a22 })
    for (const z of [-0.8, 0.8]) {
      const tyre = new T.Mesh(
        new T.CylinderGeometry(0.34, 0.34, 0.21, 10).rotateZ(Math.PI / 2),
        dark,
      )
      tyre.position.set(0, 0.34, z)
      distant.add(tyre)
    }
    const silhouette = new T.Mesh(
      new T.CapsuleGeometry(0.265, 0.7, 3, 7),
      new T.MeshStandardMaterial({ color }),
    )
    silhouette.position.set(0, 1.025, 0.17)
    silhouette.rotation.x = -0.28
    const tank = new T.Mesh(new T.BoxGeometry(0.5, 0.4, 1.67), dark)
    tank.position.y = 0.68
    distant.add(silhouette, tank)
    const beam = decal(root, yellowLight, 3.25, 6.95, 0.17 * spill, true)
    beam.position.set(0, 0.042, -3.72)
    const pool = decal(root, redLight, 0.78, 2.4, 0.62 * spill, true)
    pool.position.set(0, 0.028, 1.58)
    const ao = decal(root, shadow, 1.6, 3.6, 0.98)
    ao.position.y = 0.023
    const contacts = [-0.79, 0.79].map((z) => {
      const s = decal(root, shadow, 0.52, 1, 0.99)
      s.position.set(0, 0.024, z)
      return s
    })
    const jets = [-1, 1].map((side) => {
      const nitro = light(body, yellowLight, 0.27, 0.43, 1.6)
      nitro.position.set(side * 0.175, 0.6, 1.02)
      return nitro
    })
    return (b: Bike, r: RaceView) => {
      root.visible =
        i === 0 ||
        (r.phase !== 'grid' &&
          r.phase !== 'finish' &&
          b.s < r.distance + 70 &&
          Math.abs(b.s - r.you.s) < 370)
      const fall = b.fall
      doll.visible = root.visible && !!fall
      if (!root.visible) return
      distant.visible = i > 0 && !fall && Math.abs(b.s - r.you.s) > (low ? 30 : 50)
      body.visible = !distant.visible
      if (distant.visible) {
        root.position.copy(at(b.s, b.x))
        root.rotation.set(Math.atan(grade(b.s)), -b.course, b.tilt, 'YXZ')
        return
      }
      const { bike, wheels, lamps } = fleet[entry(i, r.you.model)]
      const { rider, pose, wind } = pilot(entry(i, r.you.pilot))
      if (bike.parent !== body) body.add(bike)
      if (fall && rider.parent !== doll) doll.add(rider)
      if (!fall && rider.parent !== body) body.add(rider)
      if (fall) {
        doll.position.copy(at(fall.riderS, fall.riderX))
        doll.rotation.set(0, 0, 0)
        ragShadow.material.opacity =
          0.8 * clamp01(1.2 + elevation(fall.riderS) - fall.joints[0].pos.y)
      }
      const s = fall ? fall.s : b.s + r.coast
      root.position.copy(at(s, fall ? fall.x : b.x))
      root.rotation.set(Math.atan(grade(s)), -heading(s), 0, 'YXZ')
      const roll = fall ? fall.rock : b.tilt
      body.rotation.set(-b.pitch, -b.yaw, roll, 'YXZ')
      const { curb, bounce, height } = rideHeight(b, s, roll)
      body.position.y = height
      if (fall) {
        root.rotation.set(0, 0, 0)
        root.position.set(fall.position.x, elevation(s), fall.position.z)
        body.position.y = fall.position.y - root.position.y
        body.quaternion.copy(fall.rotation)
        ao.position.y = 0.026
        ao.rotation.z = -fall.turn - heading(s)
      } else {
        ao.position.y = 0.026 + curb
        ao.rotation.z = -b.yaw
      }
      // Front dive and rear squat move the chassis independently. Keep
      // the wheels planted, including under acceleration and braking.
      for (const wheel of wheels) {
        wheel.rotation.x = -(b.travel + (fall?.spin ?? 0)) / 0.34
        wheel.position.y = fall
          ? 0.34
          : 0.34 - (bounce + wheel.position.z * Math.sin(b.pitch)) / Math.cos(roll)
      }
      wheels[0].rotation.order = 'YXZ'
      wheels[0].rotation.y = -b.fork
      pool.visible = !fall
      beam.visible = !fall
      beam.position.set(
        3.72 * Math.sin(b.yaw) - 0.86 * Math.sin(roll),
        0.042 + curb,
        -3.72 * Math.cos(b.yaw),
      )
      beam.rotation.z = -b.yaw
      pool.rotation.z = -b.yaw
      pool.position.set(
        -Math.sin(roll) * 0.63 - 1.58 * Math.sin(b.yaw),
        0.028 + curb,
        1.58 * Math.cos(b.yaw),
      )
      pool.material.opacity = (b.braking ? 0.95 : 0.54) * spill
      for (const [axle, patch] of contacts.entries()) {
        patch.visible = !fall
        const z = wheels[axle].position.z
        patch.position.set(
          -Math.sin(roll) * 0.14 - z * Math.sin(b.yaw),
          0.024 + curb,
          z * Math.cos(b.yaw),
        )
        patch.rotation.z = -b.yaw
      }
      for (const jet of jets) {
        jet.visible = i === 0 && r.boosting
        jet.material.opacity = 1.9 + 0.54 * Math.sin(83 * r.clock)
      }
      lamps(b.braking, i === 0 && r.boosting, b.fork)
      const sample = pose(
        b,
        r.phase === 'finish' ? r.roll : r.clock,
        r.phase === 'finish' && i === 0 && r.place === 1,
      )
      wind(reduced ? 0 : r.clock, b.v, b.tilt)
      showGear(b, r, sample)
    }
  })
  function traffic(sedan: T.Group) {
    return ['#0f2531', '#84351f', '#999899'].map((color, id) => {
      const root = group(scene)
      root.add(sedan.clone())
      outfit(root, new T.Color(color))
      trimCar(root, id)
      const ao = decal(root, shadow, 3.6, 6, 0.95)
      ao.position.y = 0.032
      for (const side of [-1, 1]) {
        decal(root, yellowLight, 2.36, 6, 0.18 * spill, true).position.set(0.61 * side, 0.046, -3.8)
        light(root, yellowLight, 1.55, 0.58, 1.12).position.set(0.61 * side, 0.79, -2.15)
        light(root, redLight, 0.65, 0.32, 1.34).position.set(0.64 * side, 0.79, 2.15)
        decal(root, redLight, 0.76, 2.3, 0.38 * spill, true).position.set(0.64 * side, 0.034, 2.38)
      }
      return (s: number, x: number, reverse: boolean, yaw: number) => {
        root.visible = s > -12 && s < LENGTH + 110
        if (!root.visible) return
        root.position.copy(at(s, x, -0.026))
        root.rotation.set(
          Math.atan(grade(s)) * (reverse ? -1 : 1),
          -heading(s) - yaw + (reverse ? Math.PI : 0),
          0,
          'YXZ',
        )
      }
    })
  }
  let cars: ReturnType<typeof traffic> = []
  async function prepare() {
    const [sedan, ...others] = await Promise.all([
      assets.model('sedan'),
      ...machines.slice(1).map((m) => assets.model(m.asset)),
    ])
    motors.push(...others)
    for (let i = 1; i < colours.length; i++) {
      if (low && i % 2 === 1) await new Promise(requestAnimationFrame)
      pilot(i)
      fleet.push(makeBike(i))
    }
    cars = traffic(sedan)
  }
  let selected = -1
  function draw(race: RaceView) {
    const p = race.you
    const key = p.pilot * machines.length + p.model
    if (selected !== key) {
      suits.forEach(({ rider }) => rider.removeFromParent())
      for (const { bike } of fleet) bike.removeFromParent()
      selected = key
    }
    bounceLight.position.copy(
      at((p.fall?.s ?? p.s) + race.coast - 1.48, (p.fall?.x ?? p.x) - 1.43, 2.35),
    )
    riders[0](race.you, race)
    race.pack.forEach((b, i) => riders[i + 1](b, race))
    cars.forEach((car, i) => {
      const c = race.cars[i]
      car(c.s, c.x, c.reverse ?? c.v < 0, c.yaw ?? 0)
    })
  }
  return { draw, prepare }
}
