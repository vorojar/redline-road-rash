import type { RaceView } from './tape'
import { links, type HangingChain } from './gear-motion'
import * as T from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { gearInfo, kinds, type Kind, type Pickup } from './gear'
import { at, grade, heading } from './road'
import { painted, softSpot, light, decal, shadow } from './paint'
import type { Bike } from './race'
import { heldGear, propScale, gripOffset, markerDistance, type pose } from './motion'

const { PI, sin, cos } = Math
const neon = (color: string) => new T.MeshBasicMaterial({ color, toneMapped: false })
const shine = painted(128, 128, (g) => {
  const strip = g.createLinearGradient(0, 0, 118, 44)
  const tones = [
    '#1b2336',
    '#8099c6',
    '#ffffff',
    '#637b9c',
    '#152b4a',
    '#c9e2ff',
    '#ffffff',
    '#344054',
    '#deedff',
  ]
  tones.forEach((c, i) => strip.addColorStop(i / (tones.length - 1), c))
  g.fillStyle = strip
  g.fillRect(0, 0, 128, 128)
})
const alloy = new T.MeshMatcapMaterial({ matcap: shine, toneMapped: false })
const black = neon('#141b2c')
const wood = painted(128, 512, (g) => {
  g.fillStyle = '#bb5a23'
  g.fillRect(0, 0, 128, 512)
  for (let i = 0; i < 50; i++) {
    g.strokeStyle = i % 2 ? '#ffcf716e' : '#4a1a0766'
    g.lineWidth = 0.8 + sin(i * 7.1) ** 2 * 1.5
    g.beginPath()
    for (let j = 0; j <= 512; j += 4)
      g.lineTo(i * 2.6 + sin(j * 0.026 + i * 0.3) * 2.6 + cos(j * 0.015) * 3, j)
    g.stroke()
  }
})

// All instances share these small meshes and maps. A road pickup and the
// corresponding bike collectible use the same silhouette and color.
function model(kind: Kind) {
  const item = new T.Group()
  const accent = neon(gearInfo[kind].color)
  const add = (shape: T.BufferGeometry, mat: T.Material) => {
    const m = new T.Mesh(shape, mat)
    item.add(m)
    return m
  }
  if (kind === 'chain') {
    const links: T.BufferGeometry[] = [],
      trim: T.BufferGeometry[] = []
    for (let i = -4; i <= 4; i++) {
      const angle = i * 0.31
      const shape = new T.TorusGeometry(0.061, 0.023, 8, 20)
        .scale(1, 1.58, 1)
        .rotateY(i % 2 ? 0.92 : -0.49)
        .rotateZ(-angle)
        .translate(0.424 * (1 - cos(angle)) - 0.124, 0.424 * sin(angle), 0)
      ;(i % 3 === 0 ? trim : links).push(shape)
    }
    add(mergeGeometries(links), alloy)
    add(mergeGeometries(trim), accent)
    return item
  }
  const timber = kind === 'wood'
  const profile = timber
    ? [
        [0, -0.53],
        [0.048, -0.53],
        [0.055, -0.496],
        [0.044, -0.45],
        [0.047, -0.22],
        [0.079, 0.104],
        [0.095, 0.435],
        [0.09, 0.483],
        [0.065, 0.515],
        [0, 0.53],
      ]
    : [
        [0, -0.52],
        [0.06, -0.52],
        [0.071, -0.49],
        [0.071, 0.47],
        [0.059, 0.5],
        [0, 0.5],
      ]
  const shaft = new T.LatheGeometry(
    profile.map(([x, y]) => new T.Vector2(x, y)),
    timber ? 20 : 10,
  )
  if (!timber) shaft.computeVertexNormals()
  add(
    shaft,
    timber
      ? new T.MeshStandardMaterial({ map: wood, roughness: 0.68, emissive: '#4b1d08' })
      : alloy,
  )
  const bands: T.BufferGeometry[] = []
  for (const y of [-0.41, -0.355, -0.3, -0.245])
    bands.push(
      new T.CylinderGeometry(timber ? 0.053 : 0.074, timber ? 0.053 : 0.074, 0.046, 12)
        .rotateZ(0.13)
        .translate(0, y, 0),
    )
  add(mergeGeometries(bands), black)
  const stripes: T.BufferGeometry[] = []
  for (const y of [-0.45, -0.201, 0.331, 0.407]) {
    const radius = timber ? (y < 0 ? 0.057 : 0.098) : 0.075
    stripes.push(new T.CylinderGeometry(radius, radius, 0.034, 16).translate(0, y, 0))
  }
  add(mergeGeometries(stripes), accent)
  return item
}
const originals = { wood: model('wood'), iron: model('iron'), chain: model('chain') }
const glows = {
  wood: softSpot(gearInfo.wood.color),
  iron: softSpot(gearInfo.iron.color),
  chain: softSpot(gearInfo.chain.color),
}
const marks = painted(256, 256, (g) => {
  g.strokeStyle = '#ffffff'
  g.lineWidth = 8
  for (let i = 0; i < 3; i++) {
    g.beginPath()
    g.arc(128, 128, 107, (i * PI * 2) / 3, (i * PI * 2) / 3 + 1.79)
    g.stroke()
  }
  g.beginPath()
  g.moveTo(72, 152)
  g.lineTo(128, 96)
  g.lineTo(184, 152)
  g.stroke()
})

function beacon(scene: T.Scene, kind: Kind) {
  const root = new T.Group()
  scene.add(root)
  const color = gearInfo[kind].color
  const floor = decal(root, marks, 1.94, 1.94, 0.88, true)
  floor.material.color.set(color)
  floor.position.y = 0.047
  const shade = decal(root, shadow, 2.3, 2.3, 0.96)
  shade.position.y = 0.041
  const point = light(root, glows[kind], 1.91, 1.91, 0.86)
  const base = light(root, glows[kind], 1.75, 0.36, 1.05)
  base.position.y = 0.11
  const disk = new T.Group()
  root.add(disk)
  const ring = new T.Mesh(new T.TorusGeometry(0.65, 0.018, 6, 42), neon(color))
  disk.add(ring)
  const lens = new T.Mesh(
    new T.CircleGeometry(0.64, 36),
    new T.MeshBasicMaterial({
      color: 0x07101b,
      opacity: 0.68,
      transparent: true,
      depthWrite: false,
    }),
  )
  lens.position.z = -0.18
  disk.add(lens)
  const released = kind === 'chain' ? hangingLinks(root) : null
  const shape = originals[kind].clone()
  disk.add(shape)
  return (item: Pickup | undefined, time: number, reduce: boolean) => {
    root.visible = !!item
    if (!item) return
    const launch = item.launch
    const { s, x } = item
    const flying = !!launch && !launch.settled
    shape.visible = !(flying && launch?.chain)
    if (!flying) released?.(null)
    floor.visible = shade.visible = base.visible = ring.visible = lens.visible = !flying
    if (launch && flying) {
      root.position.copy(launch.position)
      root.rotation.set(0, -heading(s), 0)
      released?.(launch.chain)
      disk.position.y = 0
      disk.scale.setScalar(0.72)
      disk.rotation.z = 0
      shape.rotation.set(0, reduce ? 0 : (time - launch.at) * 7, PI * 0.5)
      point.position.set(0, 0, -0.09)
      point.material.opacity = 0.36
      return
    }
    point.material.opacity = 0.33
    root.position.copy(at(s, x))
    root.rotation.set(Math.atan(grade(s)), -heading(s), 0, 'YXZ')
    const phase = reduce ? 0 : time * 3.5 + item.s * 0.1
    disk.position.y = 0.62 + 0.044 * sin(phase)
    disk.scale.setScalar(0.63)
    disk.rotation.z = 0
    shape.rotation.set(0, sin(phase * 0.73) * 0.83, -0.68 + 0.09 * sin(phase), 'ZYX')
    point.position.y = disk.position.y
    point.position.z = -0.2
    base.material.opacity = 0.36 + 0.12 * cos(phase)
    floor.material.opacity = 0.86 + 0.14 * cos(phase)
  }
}

export function roadGear(scene: T.Scene, reduced: boolean) {
  const pools = new Map<Kind, ReturnType<typeof beacon>[]>(
    kinds.map((k) => [k, [beacon(scene, k)]]),
  )
  const used = { wood: 0, iron: 0, chain: 0 }
  return (race: RaceView) => {
    for (const kind of kinds) used[kind] = 0
    if (race.phase === 'run' || race.phase === 'count' || race.phase === 'pause') {
      const s = race.you.fall?.s ?? race.you.s
      for (const item of race.gear.items) {
        const ahead = item.s - s
        if (ahead > 146 || ahead < -1.8) continue
        const kind = item.gear.kind
        const pool = pools.get(kind)!
        const index = used[kind]++
        if (!pool[index]) pool.push(beacon(scene, kind))
        pool[index](item, race.clock, reduced)
      }
    }
    for (const kind of kinds) {
      const pool = pools.get(kind)!
      for (let i = used[kind]; i < pool.length; i++) pool[i](undefined, 0, reduced)
    }
  }
}

// Convert the simulated world-space links into the same moving local frame
// as the glove. Alternating twists keep neighboring rings interlocked.
const up = new T.Vector3(0, 1, 0)
function hangingLinks(body: T.Group) {
  const shape = new T.TorusGeometry(0.034, 0.012, 8, 18).scale(1, 1.57, 1)
  const mesh = new T.InstancedMesh(shape, alloy, links)
  mesh.frustumCulled = false
  body.add(mesh)
  const matrix = new T.Object3D(),
    inverse = new T.Matrix4()
  const a = new T.Vector3(),
    d = new T.Vector3()
  return (chain: HangingChain | null) => {
    mesh.visible = !!chain
    if (!chain) return
    body.updateWorldMatrix(true, false)
    inverse.copy(body.matrixWorld).invert()
    const points = chain.points
    for (let j = 0; j < links; j++) {
      a.copy(points[j]).applyMatrix4(inverse)
      d.copy(points[j + 1])
        .applyMatrix4(inverse)
        .sub(a)
      matrix.position.copy(a).addScaledVector(d, 0.5)
      matrix.quaternion.setFromUnitVectors(up, d.normalize())
      matrix.rotateY(j % 2 ? 1.06 : -0.51)
      matrix.updateMatrix()
      mesh.setMatrixAt(j, matrix.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  }
}

export function bikeGear(body: T.Group, reduced: boolean) {
  const hand = new T.Group()
  body.add(hand)
  const dynamic = hangingLinks(body)
  const models = { wood: originals.wood.clone(), iron: originals.iron.clone() }
  for (const m of Object.values(models)) {
    m.position.y = gripOffset
    hand.add(m)
  }
  hand.scale.setScalar(propScale)
  const rim = light(hand, glows.wood, 0.43, 0.91, 0.4)
  const chainGlow = light(body, glows.chain, 0.45, 0.67, 0.39)
  const flare = light(body, glows.wood, 0.6, 0.6, 0.75)
  const ribbon = new T.BufferGeometry()
  const count = 12
  const positions = new T.BufferAttribute(new Float32Array(count * 6), 3)
  ribbon.setAttribute('position', positions)
  const ids = []
  for (let i = 2; i < count * 2; i += 2) ids.push(i - 2, i - 1, i, i - 1, i, i + 1)
  ribbon.setIndex(ids)
  const sweep = new T.Mesh(
    ribbon,
    new T.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      map: painted(64, 64, (g) => {
        const stripe = g.createLinearGradient(0, 0, 64, 0)
        stripe.addColorStop(0, '#fff0')
        stripe.addColorStop(0.74, '#fffa')
        stripe.addColorStop(1, '#ffff')
        g.fillStyle = stripe
        g.fillRect(0, 0, 64, 64)
      }),
    }),
  )
  const uvs = []
  for (let i = 0; i < count; i++) uvs.push(i / (count - 1), 0, i / (count - 1), 1)
  ribbon.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  body.add(sweep)
  sweep.frustumCulled = false
  const last = new T.Vector3()
  let previous = -1
  return (b: Bike, r: RaceView, sample: ReturnType<typeof pose> | undefined) => {
    const item = heldGear(b)
    const visible = !!item && !!sample && r.phase !== 'finish'
    const chain = visible && item?.kind === 'chain'
    dynamic(chain ? b.chain : null)
    hand.visible = visible && !chain
    chainGlow.visible = chain
    if (visible && item && sample) {
      const limb = sample.limb(sample.side)
      const age = r.clock - b.acquired
      const pulse = reduced ? 0 : Math.max(0, 1 - age * 2.5)
      if (chain) {
        chainGlow.position.copy(limb.hand)
        chainGlow.material.opacity = 0.29 + 0.55 * pulse
      } else {
        hand.position.copy(limb.hand)
        hand.quaternion.setFromUnitVectors(up, limb.gripAxis)
        models.wood.visible = item.kind === 'wood'
        models.iron.visible = item.kind === 'iron'
        rim.position.set(0, 0.47, -0.08)
        rim.material.map = glows[item.kind]
        rim.material.opacity = 0.18 + pulse * 0.64
      }
    }
    const active = b.swingGear === item ? item : null
    sweep.visible = flare.visible =
      !!sample && !!active && b.swing > 0.064 && b.swing < 0.432 && !reduced
    if (!sample || !active || !sweep.visible) {
      previous = -1
      return
    }
    // Follow the visible model in bike space, including the delayed
    // free end of the simulated chain.
    const limb = sample.limb(sample.side)
    const end =
      active.kind === 'chain' && b.chain
        ? body.worldToLocal(b.chain.points[links].clone())
        : limb.hand.clone().addScaledVector(limb.gripAxis, markerDistance)
    const dt = r.clock - previous
    const reset = previous < 0 || dt < 0 || dt > 0.14
    if (reset) last.copy(end)
    const steps = reset ? count : Math.min(count, Math.round(dt * 90))
    if (steps) {
      positions.array.copyWithin(0, steps * 6)
      for (let j = 0; j < steps; j++) {
        const f = (j + 1) / steps
        const mid = last.clone().lerp(end, f)
        const y = active.kind === 'chain' ? 0.074 : 0.054
        const i = (count - steps + j) * 2
        positions.setXYZ(i, mid.x, mid.y - y, mid.z)
        positions.setXYZ(i + 1, mid.x, mid.y + y, mid.z)
      }
      positions.needsUpdate = true
      last.copy(end)
      previous = r.clock
    }
    sweep.material.color.set(gearInfo[active.kind].color)
    sweep.material.opacity = 0.37 + sample.extension * 0.58
    flare.position.copy(end)
    flare.material.map = glows[active.kind]
    flare.material.opacity = 0.31 + sample.extension * 0.83
  }
}
