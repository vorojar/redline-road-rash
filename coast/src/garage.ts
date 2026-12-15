import * as T from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { mix, texture, vec3 } from 'three/tsl'
import { at, grade, heading } from './road'
import { clamp, type Bike, type Sprint } from './race'
import { painted, decal, light, shadow, redLight, yellowLight } from './paint'

const V = T.Vector3
const up = new V(0, 1, 0)
const q = new T.Quaternion()
const clamp01 = (n: number) => clamp(n, 0, 1)
function bend(a: T.Vector3, b: T.Vector3, r: number, t: number, pole: T.Vector3) {
  const dir = b.clone().sub(a),
    d = dir.length()
  dir.normalize()
  const u = (d * d + r * r - t * t) / (2 * d)
  pole.addScaledVector(dir, -dir.dot(pole)).normalize()
  return a
    .clone()
    .addScaledVector(dir, u)
    .addScaledVector(pole, Math.sqrt(Math.max(0, r * r - u * u)))
}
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
  return (b: Bike, time: number, finishing: boolean) => {
    const lean = b.tilt,
      tuck = clamp01(b.v / 40)
    const extension = Math.sin(Math.PI * clamp01(b.swing / 0.48)) ** 2
    const pull = b.hit > 0 ? Math.sin(clamp01(b.hit / 0.65) * Math.PI) : 0
    const hip = new V(-lean * 0.076, 0.938, 0.3 + tuck * 0.045)
    const shoulder = new V(
      -lean * 0.155 + b.side * (0.14 * extension - 0.14 * pull),
      1.36 - 0.147 * tuck + 0.009 * Math.sin(time * 3) - 0.072 * pull + 0.075 * extension,
      -0.035 - 0.095 * tuck + 0.08 * pull,
    )
    const neck = shoulder.clone().add(new V(-lean * 0.03, -0.006, -0.068))
    const twist = extension * b.side * 0.53
    const pelvis = up.clone().lerp(shoulder.clone().sub(hip).normalize(), 0.33).normalize()
    set('hips', hip, hip.clone().addScaledVector(pelvis, 0.15), 0.15)
    set('spine', hip.clone().add(new V(0, 0.06, -0.04)), shoulder, 0.46, twist)
    set('head', neck, neck.clone().add(new V(-lean * 0.025, 0.343, -0.04)), 0.37, -lean * 0.25)
    for (const k of [-1, 1]) {
      const side = k < 0 ? 'L' : 'R'
      const start = shoulder.clone().add(new V(k * 0.21, -0.025, 0).applyAxisAngle(up, twist))
      const hand = new V(k * 0.308, 1.262, -0.308)
      if (b.side === k) hand.lerp(start.clone().add(new V(k * 0.58, 0.03, -0.042)), extension)
      if (finishing && k < 0) hand.lerp(start.clone().add(new V(-0.18, 0.53, 0.08)), clamp01(time * 2))
      hand.sub(start).clampLength(0.1, 0.586).add(start)
      const elbow = bend(start, hand, 0.312, 0.281, new V(k * 0.84, -0.68, 0.57))
      set('upper_arm_' + side, start, elbow, 0.312)
      const dir = hand.clone().sub(elbow).normalize()
      const width = grip[k < 0 ? 0 : 1]
        .clone()
        .applyQuaternion(q.setFromUnitVectors(bones.get('forearm_' + side)!.axis, dir))
        .projectOnPlane(dir)
        .normalize()
      const desired = new V(-k, 0, 0).projectOnPlane(dir).normalize()
      const roll =
        Math.atan2(dir.dot(width.clone().cross(desired)), width.dot(desired)) * (1 - extension)
      set('forearm_' + side, elbow, hand, 0.281, roll * 0.2)
      set('wrist_mid_' + side, elbow, hand, 0.281, roll * 0.65)
      set('wrist_' + side, elbow, hand, 0.281, roll)
      const thigh = hip.clone().add(new V(k * 0.14, 0, 0))
      const foot = new V(k * 0.31, 0.47, 0.255)
      const knee = bend(
        thigh,
        foot,
        0.43,
        0.42,
        new V(k * (0.47 + Math.max(0, -k * lean) * 0.6), -0.1, -1),
      )
      set('thigh_' + side, thigh, knee, 0.43)
      set('shin_' + side, knee, foot, 0.42)
    }
  }
}

function bib(number: string) {
  const map = painted(512, 512, (g) => {
    g.textAlign = 'center'
    g.font = 'italic 800 94px "Barlow Condensed"'
    for (const x of [128, 384]) {
      g.fillStyle = '#171a1f'
      g.beginPath()
      g.roundRect(x - 47, 211, 94, 111, 9)
      g.fill()
      g.fillStyle = '#fff6da'
      g.fillText(number, x, 299, 80)
    }
  })
  map.flipY = false
  return texture(map)
}

function outfit(root: T.Object3D, tint: T.Color, number?: string) {
  root.traverse((o) => {
    if (!(o instanceof T.Mesh)) return
    o.castShadow = true
    o.receiveShadow = true
    const m = o.material as T.MeshStandardMaterial
    if (m.name === 'Jacket leather' || m.name === 'Suit limbs') {
      const suit = new T.MeshStandardNodeMaterial()
      const pattern = texture(m.map!)
      const fabric = pattern.rgb.mul(mix(vec3(1), vec3(tint.r, tint.g, tint.b), pattern.a))
      if (m.name === 'Jacket leather' && number) {
        const numberPlate = bib(number)
        suit.colorNode = mix(fabric, numberPlate.rgb, numberPlate.a)
      } else suit.colorNode = fabric
      suit.side = m.side
      suit.normalMap = m.normalMap
      suit.roughness = 0.47
      suit.metalness = 0.09
      o.material = suit
    } else if (m.name === 'Racing helmet') {
      const helmet = new T.MeshStandardNodeMaterial()
      helmet.colorNode = texture(m.map!)
        .r.mul(0.8)
        .add(0.26)
        .mul(vec3(tint.r, tint.g, tint.b))
      helmet.side = m.side
      helmet.metalness = 0.32
      helmet.roughness = 0.18
      o.material = helmet
    } else if (m.name === 'StreetPaint' || m.name === 'Paint') {
      const paint = m.clone()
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

export async function garage(scene: T.Scene) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const [person, motor, sedan] = await Promise.all(
    ['rider', 'ratchet', 'sedan'].map(
      async (asset) => (await loader.loadAsync('./art/' + asset + '.glb')).scene,
    ),
  )
  function group(parent: T.Object3D) {
    const root = new T.Group()
    parent.add(root)
    return root
  }
  const riders = ['#ff5317', '#26a2c7', '#ffcc4a', '#dee3da'].map((color, i) => {
    const root = group(scene),
      body = group(root)
    const bike = motor.clone(),
      rider = clone(person)
    const pose = poseRig(rider)
    body.add(bike, rider)
    outfit(body, new T.Color(color), ['07', '19', '42', '86'][i])
    const wheels = ['WheelFront', 'WheelRear'].map((k) => bike.getObjectByName(k)!)
    wheels[1].scale.x *= 1.25
    const lightBar = new T.Mesh(
      new T.BoxGeometry(0.175, 0.021, 0.036),
      new T.MeshBasicMaterial({ color: 0xff290a, toneMapped: false }),
    )
    lightBar.position.set(0, 0.941, 0.97)
    body.add(lightBar)
    const tail = light(body, redLight, 0.63, 0.25, 1.2)
    tail.position.set(0, 0.938, 1.005)
    const pool = decal(root, redLight, 0.54, 3.6, 0.62, true)
    pool.position.set(0, 0.028, 1.58)
    const ao = decal(root, shadow, 1.6, 3.6, 0.98)
    ao.position.y = 0.023
    const contacts = [-0.79, 0.79].map((z) => {
      const s = decal(root, shadow, 0.52, 1, 0.99)
      s.position.set(0, 0.024, z)
      return s
    })
    const jets = [-1, 1].map((side) => {
      const nitro = light(body, yellowLight, 0.42, 0.63, 1.6)
      nitro.position.set(side * 0.218, 0.345, 1.03)
      return nitro
    })
    return (b: Bike, r: Sprint) => {
      root.visible = i === 0 || (r.phase !== 'grid' && r.phase !== 'finish' && b.s < 285)
      if (!root.visible) return
      const s = b.s + r.coast
      root.position.copy(at(s, b.x))
      root.rotation.set(Math.atan(grade(s)), -heading(s), 0, 'YXZ')
      body.rotation.z = b.tilt
      body.position.y = 0.024 * (1 - Math.cos(b.tilt)) + 0.003 * Math.sin(s * 3.8)
      for (const wheel of wheels) wheel.rotation.x = -s / 0.337
      pool.position.x = -Math.sin(b.tilt) * 0.63
      for (const s of contacts) s.position.x = -Math.sin(b.tilt) * 0.17
      for (const jet of jets) {
        jet.visible = i === 0 && r.boosting
        jet.material.opacity = 1.9 + 0.54 * Math.sin(83 * r.clock)
      }
      tail.material.opacity = i === 0 && r.boosting ? 2 : 1.12
      pose(b, r.phase === 'finish' ? r.roll : r.clock, r.phase === 'finish' && i === 0 && r.place === 1)
    }
  })
  const cars = ['#0f2531', '#84351f', '#999899'].map((color) => {
    const root = group(scene)
    root.add(sedan.clone())
    outfit(root, new T.Color(color))
    const ao = decal(root, shadow, 3.6, 6, 0.95)
    ao.position.y = 0.032
    for (const side of [-1, 1]) {
      light(root, yellowLight, 1.55, 0.58, 1.12).position.set(0.61 * side, 0.79, -2.15)
      light(root, redLight, 0.65, 0.32, 1.34).position.set(0.64 * side, 0.79, 2.15)
      decal(root, redLight, 0.64, 3.1, 0.38, true).position.set(0.64 * side, 0.034, 2.38)
    }
    return (s: number, x: number, reverse: boolean) => {
      root.visible = s < 290 && s > -12
      if (!root.visible) return
      root.position.copy(at(s, x))
      root.rotation.set(
        Math.atan(grade(s)) * (reverse ? -1 : 1),
        -heading(s) + (reverse ? Math.PI : 0),
        0,
        'YXZ',
      )
    }
  })
  return (race: Sprint) => {
    riders[0](race.you, race)
    race.pack.forEach((b, i) => riders[i + 1](b, race))
    race.cars.forEach((c, i) => cars[i](c.s, c.x, c.v < 0))
  }
}
