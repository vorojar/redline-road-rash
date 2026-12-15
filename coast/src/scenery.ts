import { nearby } from './sections'
import type { Assets } from './assets'
import { lighting } from './weather'
import { dot, mix } from 'three/tsl'
import { onBridge, covered, bridges, villages } from './layout'
import { landmarks } from './landmarks'
import { turns, seaLevel } from './track'
import * as T from 'three/webgpu'
import { texture, uv, vec3, smoothstep, positionWorld, uniform, vec2 } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { at, grade, heading } from './road'
import { painted, label, light, yellowLight } from './paint'
import { harbor, inTown, setback } from './harbor'
import { LENGTH } from './race'

const { sin, cos, PI } = Math
const v = (x: number, y: number, z: number) => new T.Vector3(x, y, z)
const std = (color: string, roughness = 0.75, metalness = 0) =>
  new T.MeshStandardMaterial({ color, roughness, metalness })
function geom(pos: number[], tex: number[], index: number[]) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(tex, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}
export async function scenery(scene: T.Scene, low: boolean, assets: Assets) {
  let seed = 87391
  function rnd() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  const [wind, [sky, stone, relief, asphalt, normal, rough, tree]] = await Promise.all([
    harbor(scene, low, assets),
    Promise.all(
      [
        'horizon.webp',
        'rock_diff.jpg',
        'rock_nor_gl.jpg',
        'road_Color.webp',
        'road_NormalGL.webp',
        'road_Roughness.webp',
        'cypress.webp',
      ].map((file) => assets.texture(file)),
    ),
  ])
  for (const t of [sky, stone, asphalt, tree]) t.colorSpace = T.SRGBColorSpace
  for (const t of [stone, relief, asphalt, normal, rough]) {
    t.wrapS = t.wrapT = T.RepeatWrapping
    t.anisotropy = low ? 4 : 8
  }
  function mesh<G extends T.BufferGeometry, M extends T.Material>(g: G, m: M, cast = false) {
    const obj = new T.Mesh(g, m)
    obj.castShadow = cast
    obj.receiveShadow = true
    scene.add(obj)
    return obj
  }
  const ambient = new T.HemisphereLight(0xfff1eb, 0x8aa4c1, 1.15)
  scene.add(ambient)
  const sun = new T.DirectionalLight(0xffdca6, 2.65)
  sun.castShadow = true
  sun.shadow.mapSize.setScalar(low ? 1024 : 2048)
  Object.assign(sun.shadow.camera, {
    near: 1,
    far: 142,
    left: -28,
    right: 28,
    bottom: -21,
    top: 21,
  })
  sun.shadow.bias = -0.00025
  sun.shadow.normalBias = 0.022
  sun.shadow.camera.updateProjectionMatrix()
  scene.add(sun, sun.target)
  scene.fog = new T.FogExp2(0xe4beb0, 0.0043)

  // Keep the horizon fixed at infinity; reflect the same coastline in vehicle paint.
  const panorama = painted(low ? 768 : 2048, low ? 384 : 1024, (g) => {
    if (low) g.scale(0.375, 0.375)
    const src = sky.image as HTMLImageElement
    g.fillStyle = '#46566a'
    g.fillRect(0, 0, 2048, 1024)
    const sx = src.width * 0.307,
      width = 1030,
      height = 350
    const yaw = -0.29
    const left = 2048 * (0.25 + yaw / (2 * PI)) - (sx / src.width) * width
    const top = 512 - height * 0.527
    for (const offset of [-2048, 0, 2048]) {
      for (const j of [0, 1]) {
        g.save()
        g.translate(left + offset + (j ? 2 * width : 0), top)
        if (j) g.scale(-1, 1)
        g.drawImage(src, 0, 0, width, height)
        g.drawImage(src, 0, 0, src.width, 2, 0, -400, width, 400)
        g.drawImage(src, 0, src.height - 2, src.width, 2, 0, height, width, 400)
        g.restore()
      }
    }
  })
  panorama.mapping = T.EquirectangularReflectionMapping
  scene.background = panorama
  scene.environment = panorama
  scene.environmentIntensity = 1.28
  const skyPos: number[] = [],
    skyUV: number[] = [],
    skyIndices: number[] = []
  // Complete the reverse view with the same graded material. A half dome
  // leaked the ungraded environment map at the edge of wide phone screens.
  const bearing = (u: number) => (u - 0.307) * PI - 0.29
  const panoramaU = (u: number) => 1 - Math.abs(1 - u)
  for (let j = 0; j <= 44; j++)
    for (let i = 0; i <= 144; i++) {
      const u = i / 72,
        f = j / 44
      const a = bearing(u),
        el = (f - 0.473) * 1.074
      skyPos.push(460 * cos(el) * sin(a), 460 * sin(el), -460 * cos(el) * cos(a))
      skyUV.push(panoramaU(u), f)
      if (i && j) {
        const k = j * 145 + i
        skyIndices.push(k - 146, k - 145, k, k - 146, k, k - 1)
      }
    }
  const skyTint = uniform(new T.Color(0xffffff))
  const grey = uniform(0)
  const wet = uniform(0)
  const skyShader = new T.MeshBasicNodeMaterial({
    side: T.DoubleSide,
    toneMapped: false,
    fog: false,
  })
  const skySample = texture(sky)
  const gradeSky = (sample: typeof skySample) =>
    mix(sample.rgb, vec3(dot(sample.rgb, vec3(0.25, 0.65, 0.1))), grey).mul(skyTint)
  skyShader.colorNode = gradeSky(skySample)
  const dome = mesh(geom(skyPos, skyUV, skyIndices), skyShader)
  const clock = uniform(0)
  const water = new T.MeshBasicNodeMaterial()
  water.fog = false
  water.toneMapped = false
  const q = positionWorld.xz.mul(0.09)
  const shimmer = texture(rough, q.mul(vec2(0.19, 0.49)).add(vec2(clock.mul(0.04), 0))).r
  water.colorNode = gradeSky(texture(sky, uv().add(vec2(shimmer.sub(0.5).mul(0.015), 0)))).mul(
    shimmer.mul(0.36).add(0.76),
  )
  // Sea around the stacks, feathered into the distant panoramic ocean.
  water.transparent = true
  water.depthWrite = false
  water.opacityNode = smoothstep(0.46, 0.22, uv().y)
  const waterPos: number[] = [],
    waterUV: number[] = [],
    waterIds: number[] = []
  for (let j = 0; j <= 42; j++)
    for (let i = 0; i <= 96; i++) {
      const u = i / 48,
        f = 0.462 - j * 0.0109
      const a = bearing(u),
        r = -seaLevel / Math.tan((0.473 - f) * 1.074)
      waterPos.push(r * sin(a), seaLevel, -r * cos(a))
      waterUV.push(panoramaU(u), f)
      if (i && j) {
        const k = j * 97 + i
        waterIds.push(k - 98, k, k - 97, k - 98, k - 1, k)
      }
    }
  water.side = T.DoubleSide
  const sea = mesh(geom(waterPos, waterUV, waterIds), water)
  sea.renderOrder = -1
  function ribbon(
    mat: T.Material,
    x0: number,
    x1: number,
    y: number,
    start = -22,
    end = 310,
    repeat = 1,
    origin = start,
  ) {
    const p: number[] = [],
      t: number[] = [],
      ids: number[] = []
    const n = Math.ceil((end - start) * (low ? 0.75 : 1.4))
    for (let i = 0; i <= n; i++) {
      const s = start + (i * (end - start)) / n
      p.push(...at(s, x0, y).toArray(), ...at(s, x1, y).toArray())
      t.push(0, (s - origin) / repeat, (x1 - x0) / repeat, (s - origin) / repeat)
      if (i) {
        const k = i * 2
        ids.push(k - 2, k - 1, k, k, k - 1, k + 1)
      }
    }
    return mesh(geom(p, t, ids), mat)
  }
  // Dry aggregate: broad diffuse skylight, 30% of the standard dielectric
  // specular response, no water film or reflected copies of roadside objects.
  const road = new T.MeshPhysicalNodeMaterial()
  const tex = texture(asphalt)
  const grain = texture(rough).r
  const wear = painted(low ? 384 : 768, low ? 1024 : 4096, (g) => {
    if (low) g.scale(0.5, 0.25)
    g.fillStyle = '#fafafa'
    g.fillRect(0, 0, 768, 4096)
    // Eight soft wheel tracks running lengthwise through the four lanes.
    for (const x of [73, 169, 242, 335, 433, 526, 599, 695]) {
      const track = g.createLinearGradient(x - 28, 0, x + 28, 0)
      track.addColorStop(0, '#36363600')
      track.addColorStop(0.5, '#2424242c')
      track.addColorStop(1, '#36363600')
      g.fillStyle = track
      g.fillRect(x - 28, 0, 56, 4096)
    }
    for (let n = 0; n < 22; n++) {
      let x = 40 + 680 * rnd(),
        y = 120 + 3800 * rnd()
      if (n % 4 === 0) {
        g.fillStyle = '#55555542'
        g.strokeStyle = '#32323254'
        g.lineWidth = 1.8
        g.beginPath()
        g.roundRect(x - 48, y - 49, 80 + rnd() * 68, 76 + rnd() * 113, 3)
        g.fill()
        g.stroke()
      }
      g.beginPath()
      g.moveTo(x, y)
      const dx = (rnd() - 0.5) * 5,
        dy = (rnd() - 0.5) * 8
      for (let j = 0; j < 31; j++) {
        x += dx + (rnd() - 0.5) * 9
        y += dy + (rnd() - 0.5) * 10
        g.lineTo(x, y)
        if (j === 15) {
          g.lineTo(x + 14, y - 7)
          g.lineTo(x + 21, y - 15)
          g.moveTo(x, y)
        }
      }
      g.strokeStyle = '#22222295'
      g.lineWidth = 0.85 + rnd() * 1.6
      g.stroke()
    }
  })
  wear.colorSpace = T.NoColorSpace
  wear.wrapT = T.RepeatWrapping
  const mask = texture(wear, uv().mul(vec2(4.7 / 11.7, 4.7 / 62))).r
  const variation = texture(rough, uv().mul(vec2(0.29, 0.086))).r
  road.colorNode = tex.rgb
    .mul(vec3(0.76, 0.79, 0.85))
    .mul(mask)
    .mul(variation.mul(0.26).add(0.8))
    .mul(wet.mul(-0.35).add(1))
  const puddles = texture(rough, uv().mul(vec2(0.18, 0.19))).r
  const patches = smoothstep(0.57, 0.81, puddles.mul(0.74).add(variation.mul(0.26)))
    .mul(0.77)
    .add(0.23)
    .mul(wet)
  road.specularIntensityNode = patches.mul(0.7).add(0.3)
  road.roughnessNode = grain.mul(0.17).add(0.74).sub(patches.mul(0.63))
  road.normalMap = normal
  road.normalScale.setScalar(0.77)
  const endRoad = LENGTH + 106
  const white = std('#e5e1cb', 0.81),
    amber = std('#ffb42a', 0.78)
  const charcoal = std('#24252a'),
    zinc = std('#abb0b6', 0.38, 0.67)
  const dark = std('#4b4441', 0.7, 0.23)
  const gold = new T.MeshBasicMaterial({ color: 0xffc245, toneMapped: false })
  const red = new T.MeshBasicMaterial({ color: 0xfe4019, toneMapped: false })
  const silver = std('#ccc4ac', 0.62)
  const markings = new Map<T.Material, T.BufferGeometry[]>()
  function batch(g: T.BufferGeometry, m: T.Material) {
    if (!markings.has(m)) markings.set(m, [])
    markings.get(m)!.push(g.index ? g.toNonIndexed() : g)
  }
  function box(
    s: number,
    x: number,
    h: number,
    w: number,
    t: number,
    d: number,
    m: T.Material,
    angle = 0,
  ) {
    const p = at(s, x, h)
    batch(
      new T.BoxGeometry(w, t, d)
        .rotateZ(angle)
        .rotateX(Math.atan(grade(s)))
        .rotateY(-heading(s))
        .translate(p.x, p.y, p.z),
      m,
    )
  }
  function pole(p: T.Vector3, rt: number, rb: number, h: number, m: T.Material, n = 12) {
    batch(new T.CylinderGeometry(rt, rb, h, n).translate(p.x, p.y + h / 2, p.z), m)
  }
  function link(a: T.Vector3, b: T.Vector3, r: number, m: T.Material, n = 6) {
    const l = a.distanceTo(b),
      center = a.clone().lerp(b, 0.5)
    const rot = new T.Quaternion().setFromUnitVectors(v(0, 1, 0), b.clone().sub(a).normalize())
    batch(
      new T.CylinderGeometry(r, r, l, n)
        .applyQuaternion(rot)
        .translate(center.x, center.y, center.z),
      m,
    )
  }
  const edgeMat = new T.MeshStandardMaterial({ map: stone, normalMap: relief, color: 0x857565 })
  for (const s of [0, LENGTH]) {
    for (let i = 0; i < 24; i++)
      for (let j = 0; j < 2; j++)
        box(
          s + j * 0.43,
          -4.945 + i * 0.43,
          0.016,
          0.431,
          0.012,
          0.431,
          (i + j) % 2 ? charcoal : white,
        )
  }

  const crag = new T.MeshStandardMaterial({
    map: stone,
    normalMap: relief,
    roughness: 0.86,
    color: 0xb6a99a,
    side: T.DoubleSide,
  })
  const unit = new T.BoxGeometry()
  function stretch(from: number, until: number) {
    const parts = new T.Group()
    const posts = new Map<T.Material, T.Matrix4[]>()
    const dummy = new T.Object3D()
    function post(s: number, x: number, h: number, w: number, t: number, d: number, m: T.Material) {
      if (!low) {
        box(s, x, h, w, t, d, m)
        return
      }
      if (!posts.has(m)) posts.set(m, [])
      dummy.position.copy(at(s, x, h))
      dummy.rotation.set(Math.atan(grade(s)), -heading(s), 0, 'YXZ')
      dummy.scale.set(w, t, d)
      dummy.updateMatrix()
      posts.get(m)!.push(dummy.matrix.clone())
    }
    function addRibbon(
      mat: T.Material,
      x0: number,
      x1: number,
      y: number,
      start: number,
      end: number,
      repeat: number,
    ) {
      parts.add(
        ribbon(mat, x0, x1, y, from === 0 ? start : from, Math.min(until, end), repeat, start),
      )
    }
    addRibbon(road, -5.85, 5.85, 0, -22, endRoad, 4.7)
    for (const side of [-1, 1]) {
      addRibbon(white, side * 5.16 - 0.076, side * 5.16 + 0.076, 0.012, -20, endRoad, 5)
      addRibbon(amber, side * 0.118 - 0.052, side * 0.118 + 0.052, 0.013, -20, endRoad, 5)
      addRibbon(edgeMat, side * 6.8 - 1.02, side * 6.8 + 1.02, -0.02, -22, endRoad, 3.1)
      for (let s = from === 0 ? -12 : from + 3; s < until; s += 5) {
        post(s, 0.12 * side, 0.035, 0.089, 0.026, 0.16, gold)
        if (s % 2 === 0) post(s, side * 2.63, 0.009, 0.094, 0.013, 2.45, white)
      }
      for (let s = from === 0 ? -16 : from; s < until; s += 4) {
        if (side > 0 && inTown(s)) continue
        post(s, 5.78 * side, 0.366, 0.118, 0.772, 0.14, dark)
        if (s % 8 === 0) {
          post(s, 5.78 * side, 0.77, 0.16, 0.32, 0.14, silver)
          post(s, 5.78 * side, 0.83, 0.136, 0.108, 0.16, side < 0 ? gold : red)
        }
      }
      // Continuous profiled beam follows both elevation and bend, without a gap at the posts.
      const profile = [
        [0, 0.35],
        [0.044, 0.4],
        [-0.036, 0.47],
        [0.027, 0.54],
        [-0.036, 0.61],
        [0.04, 0.69],
        [0, 0.73],
      ]
      const pos: number[] = [],
        t: number[] = [],
        ids: number[] = []
      const step = low ? 1 : 0.5
      const base = from === 0 ? -16 : from
      for (let i = 0; i <= (until - base) / step; i++)
        for (let j = 0; j < profile.length; j++) {
          const [dx, y] = profile[j]
          pos.push(...at(base + i * step, side * (5.68 + dx), y).toArray())
          t.push(i * 0.1, j * 0.16)
          const k = i * 7 + j
          if (i && j && !(side > 0 && inTown(base + i * step - step / 2)))
            ids.push(k - 8, k - 7, k, k - 8, k, k - 1)
        }
      zinc.side = T.DoubleSide
      parts.add(mesh(geom(pos, t, ids), zinc, !low))
    }
    const p: number[] = [],
      t: number[] = [],
      ids: number[] = []
    const base = from === 0 ? -25 : from
    const rows = low ? 10 : 24
    for (let i = 0; i <= until - base; i++) {
      const s = base + i
      const bridgeClearance = Math.max(
        ...bridges.map(([a, b]) => T.MathUtils.smoothstep(Math.min(s - a, b - s), -25, 0)),
      )
      const height = (13 + 6 * sin(s * 0.094) + 3 * cos(s * 0.16)) * (1 - bridgeClearance)
      const retreat = setback(s) * 17.4 + bridgeClearance * 57
      for (let j = 0; j <= rows; j++) {
        const f = j / rows
        // Shared edge vertices must not depend on the order of streaming.
        const noise = low ? Math.sin(s * 73.73 + j * 97.51) * 0.5 + 0.5 : rnd()
        const x =
          6.2 +
          retreat +
          f * 10 +
          Math.sqrt(f) * (1.66 * sin(s * 0.44 + f * 6) + 1.2 * cos(s * 0.93) + noise) +
          2.1 * sin(s * 0.09) ** 2
        const y = -1 + f * (height + (low ? 1 - noise : rnd()) * 2) + sin(f * 12 + s * 0.21) * 0.64
        p.push(...at(s, x, y).toArray())
        t.push(s / 6, y / 5 + x / 14)
        const k = i * (rows + 1) + j
        if (i && j) ids.push(k - rows - 2, k - rows - 1, k, k - rows - 2, k, k - 1)
      }
    }
    parts.add(mesh(geom(p, t, ids), crag, !low))

    for (const [mat, matrices] of posts) {
      const set = new T.InstancedMesh(unit, mat, matrices.length)
      matrices.forEach((mat, i) => set.setMatrixAt(i, mat))
      set.receiveShadow = true
      parts.add(set)
    }
    scene.add(parts)
    return parts
  }
  const active = new Map<number, T.Group>()
  function stream(s: number) {
    for (const [from, until] of nearby(s, endRoad)) {
      if (!active.has(from)) active.set(from, stretch(from, until))
    }
    for (const [from, group] of active) {
      if (from > s - 860 && from < s + 800) continue
      group.removeFromParent()
      for (const obj of group.children) {
        if (obj instanceof T.InstancedMesh) obj.dispose()
        else if (obj instanceof T.Mesh) obj.geometry.dispose()
      }
      active.delete(from)
    }
  }
  if (!low) stretch(0, endRoad)
  const rocks: T.BufferGeometry[] = []
  function rock(center: T.Vector3, rx: number, ry: number, rz: number) {
    const g = new T.DodecahedronGeometry(1, low ? 0 : 1)
    const pos = g.attributes.position
    for (let j = 0; j < pos.count; j++) {
      const x = pos.getX(j),
        y = pos.getY(j),
        z = pos.getZ(j)
      const m = 0.86 + 0.14 * sin(8 * x + 3 * y) * cos(4 * z - 5 * y) + 0.08 * sin(11 * z - 2 * x)
      pos.setXYZ(j, x * m * rx + ry * y * 0.13, y * ry * m, z * rz * m)
      g.attributes.uv.setXY(j, (x * rx * 0.45 + z * rz) * 0.19, (y * ry + z * rz * 0.17) * 0.19)
    }
    g.computeVertexNormals()
    // Break up the repeating silhouettes along the sea wall.
    g.rotateY(2.4 * sin(center.x * 1.3 + center.z * 0.72))
    g.translate(center.x, center.y, center.z)
    rocks.push(g)
  }
  for (let s = -16; s < 290; s += 1.4) {
    if (!inTown(s)) {
      rock(at(s, 8.9 + rnd() * 1.6, 0.86), 2 + rnd() * 1.25, 2 + rnd() * 4, 2 + rnd() * 2)
      rock(at(s, 6.7, 0.02), 0.2 + rnd() * 0.58, 0.23 + rnd() * 0.74, 0.5 + rnd() * 0.83)
    }
    rock(at(s, -8.6 - rnd() * 1.65, -6.2 - rnd()), 3 + rnd(), 6.4 + rnd(), 4.1 + rnd() * 3)
  }
  for (let s = -10; s < 289; s += 4.6 + rnd() * 4.9) {
    rock(
      at(s, -11.4 - rnd() * 4, -11.7 + rnd() * 2),
      5 + rnd() * 3,
      7.2 + rnd() * 2.7,
      6 + rnd() * 3,
    )
  }

  const cypress = new T.MeshBasicMaterial({
    map: tree,
    alphaTest: 0.48,
    side: T.DoubleSide,
    color: 0xd0c1a9,
  })
  const grass: T.BufferGeometry[] = []
  const scrub = std('#967338')
  scrub.side = T.DoubleSide
  for (let s = -10; s < 288; s += low ? 0.58 : 0.26) {
    for (const side of [-1, 1]) {
      if (side > 0 && inTown(s)) continue
      const base = at(s, side * (6 + rnd() * 0.92), -0.13)
      for (let b = 0; b < (low ? 4 : 10); b++) {
        const h = 0.2 + rnd() * 0.65
        const g = new T.ConeGeometry(0.035, h, 3, 1, true)
          .rotateZ(0.56 - rnd() * 1.2)
          .rotateY(rnd() * 5)
        grass.push(g.translate(base.x + rnd() * 0.18, base.y + h * 0.5, base.z + rnd() * 0.18))
      }
    }
  }
  mesh(mergeGeometries(grass), scrub)
  for (let s = -11; s < endRoad; s += 10 + rnd() * 12) {
    if (inTown(s) || onBridge(s) || covered(s)) continue
    const size = 4 + rnd() * 6
    const base = at(s, 9.6 + rnd() * 2, size * 0.49 - 0.64)
    const plant = new T.PlaneGeometry(size * (1 + rnd() * 0.56), size).rotateY(
      -heading(s) + (rnd() - 0.5) * 0.48,
    )
    if (rnd() > 0.5) plant.scale(-1, 1, 1)
    batch(plant.translate(base.x, base.y, base.z), cypress)
  }
  for (const s of [45, 137, 237]) {
    rock(at(s, -8.4, -4.6), 3, 5.8, 4)
    const base = at(s, -8.6, 2.3)
    batch(
      new T.PlaneGeometry(10, 7).rotateY(-heading(s) + 0.25).translate(base.x, base.y, base.z),
      cypress,
    )
  }

  // Focal point off the outside of the first bend.
  const cape = at(117, -47)
  const foot = v(cape.x, -0.75, cape.z)
  rock(v(cape.x, -14, cape.z), 15, 17, 17)
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4
    rock(
      v(cape.x + sin(a) * 14, -15 + rnd() * 3, cape.z + cos(a) * 12),
      4 + rnd() * 6,
      7 + rnd() * 7,
      4 + rnd() * 7,
    )
  }
  // The outlying stacks and trees use a coarser silhouette along the long coast.
  const stackGeometry = new T.DodecahedronGeometry(1, 0)
  const stacks = new T.InstancedMesh(stackGeometry, crag, Math.ceil((endRoad - 287) / 4) * 2)
  const transform = new T.Object3D()
  let instance = 0
  for (let s = 287; s < endRoad; s += 4) {
    for (const side of [-1, 1]) {
      if (onBridge(s) || covered(s) || (side === 1 && inTown(s))) continue
      transform.position.copy(at(s, side * (8.95 + rnd()), side < 0 ? -5.5 : 0))
      transform.rotation.y = rnd() * PI
      transform.scale.set(2.2 + rnd(), side < 0 ? 6.2 + rnd() : 1.3 + rnd() * 4, 3 + rnd())
      transform.updateMatrix()
      stacks.setMatrixAt(instance++, transform.matrix)
    }
  }
  stacks.count = instance
  stacks.receiveShadow = true
  scene.add(stacks)
  // A headland closes the sightline beyond the finish. Keep the real road
  // inside the opening so the camera can follow the winner past the banner.
  for (let k = 0; k < 21; k++) {
    const x = k * 3 - 24
    const outside = Math.abs(x) > 9
    const radius = outside ? 4 + rnd() * 3 : 4
    const y = outside ? rnd() * 6 : 12.8 + rnd() * 2
    rock(at(LENGTH + 83.0 + rnd() * 9, x, y), radius, outside ? 13 + rnd() * 9 : 7, 9 + rnd() * 6)
  }
  const portal = std('#696258')
  const voidMat = new T.MeshBasicMaterial({ color: 0x08090c })
  const face = new T.Shape()
  face.moveTo(-6.2, -1)
  face.lineTo(6.2, -1)
  face.lineTo(6.2, 2)
  face.absarc(0, 2, 6.2, 0, PI, false)
  face.closePath()
  const hole = new T.ShapeGeometry(face).rotateY(-heading(LENGTH + 71.0))
  const back = at(LENGTH + 72.0)
  batch(hole.translate(back.x, back.y, back.z), voidMat)
  for (const side of [-1, 1]) {
    box(LENGTH + 71.0, side * 6.47, 1, 1.1, 3, 1.25, portal)
    for (let k = 0; k < 4; k++)
      box(LENGTH + 70.32, side * 6.31, 0.32 + k * 0.55, 0.54, 0.55, 0.15, k % 2 ? charcoal : amber)
  }
  for (let k = 0; k < 25; k++) {
    const a = ((k + 0.5) * PI) / 25
    box(
      LENGTH + 71.0,
      cos(a) * 6.47,
      2 + sin(a) * 6.47,
      1.09,
      0.853,
      1.25,
      k % 4 === 0 ? silver : portal,
      a,
    )
  }
  for (const side of [-1, 1])
    for (let k = 0; k < 3; k++) {
      box(LENGTH + 71.45, side * (3.4 - k * 0.55), 5.8 - k * 0.52, 0.61, 0.16, 0.32, gold)
    }
  for (const s of [LENGTH + 50.0, LENGTH + 57.0, LENGTH + 64.0]) {
    const treePos = at(s, -7.1, 3.15)
    batch(
      new T.PlaneGeometry(9.8, 7.7).rotateY(-heading(s)).translate(treePos.x, treePos.y, treePos.z),
      cypress,
    )
  }
  mesh(mergeGeometries(rocks), crag, true)
  pole(foot.clone().add(v(0, -4, 0)), 4, 5, 4, dark, 24)
  pole(foot, 2.25, 3.3, 7, white, 24)
  pole(foot.clone().add(v(0, 7, 0)), 1.82, 2.25, 3.6, std('#c8371d'), 24)
  pole(foot.clone().add(v(0, 10.6, 0)), 1.48, 1.82, 3.5, white, 24)
  pole(foot.clone().add(v(0, 14, 0)), 2.08, 1.46, 0.82, charcoal, 24)
  pole(foot.clone().add(v(0, 14.82, 0)), 1.16, 1.16, 2, gold)
  pole(foot.clone().add(v(0, 16.82, 0)), 0.12, 1.65, 1.16, charcoal)
  for (let i = 0; i < 4; i++) {
    const y = 3 + i * 2.8
    const radius = 3.3 - y * 0.137
    for (let j = 0; j < 6; j++) {
      const a = (PI * j) / 3
      batch(
        new T.BoxGeometry(0.58, 1.07, 0.27)
          .rotateY(a)
          .translate(foot.x + radius * sin(a), foot.y + y, foot.z + radius * cos(a)),
        charcoal,
      )
    }
  }
  for (let i = 0; i < 10; i++) {
    const a = i * 0.62832
    pole(foot.clone().add(v(1.19 * sin(a), 14.75, 1.19 * cos(a))), 0.064, 0.064, 2.1, dark)
    pole(foot.clone().add(v(1.96 * sin(a), 14.75, 1.96 * cos(a))), 0.04, 0.04, 0.84, dark)
  }
  batch(
    new T.TorusGeometry(1.96, 0.05, 6, 24)
      .rotateX(PI / 2)
      .translate(foot.x, foot.y + 15.54, foot.z),
    dark,
  )
  const beam = light(scene, yellowLight, 9, 5, 1)
  beam.position.copy(foot).add(v(0, 15.9, 1.27))
  const warning = new T.MeshBasicMaterial({
    map: painted(256, 320, (g) => {
      g.fillStyle = '#ffc135'
      g.fillRect(0, 0, 256, 320)
      g.fillStyle = '#171819'
      g.beginPath()
      g.moveTo(20, 0)
      g.lineTo(139, 0)
      g.lineTo(240, 160)
      g.lineTo(139, 320)
      g.lineTo(20, 320)
      g.lineTo(121, 160)
      g.fill()
    }),
    side: T.DoubleSide,
  })
  for (const turn of turns) {
    const start = turn.start + 10,
      side = turn.angle < 0 ? 1 : -1
    for (let j = 0; j < 4; j++) {
      const s = start + 6 * j
      box(s, side * 5.92, 1, 0.065, 2, 0.065, dark)
      const m = at(s, side * 5.92, 1.67)
      batch(
        new T.PlaneGeometry(0.9, 1.12)
          .rotateZ(side > 0 ? PI : 0)
          .rotateY(-heading(s) - side * 0.37)
          .translate(m.x, m.y, m.z),
        warning,
      )
    }
  }
  const banner = new T.MeshBasicMaterial({
    map: label('FINISH', '#111516', '#ffba21', 6),
    side: T.DoubleSide,
  })
  for (const sign of [-1, 1]) box(LENGTH, 5.86 * sign, 3, 0.22, 6, 0.22, charcoal)
  for (const s of [-16, LENGTH]) {
    const start = s < 0
    const x = start ? 0 : 7.4
    const width = start ? 17.8 : 2.96
    box(s, x, 0.46, width, 0.92, 0.2, charcoal)
    for (let i = -2; i <= 2; i++) box(s, x + (i * width) / 5, 0.62, width * 0.116, 0.24, 0.23, gold)
  }
  const top = at(LENGTH, 0, 5.63)
  batch(
    new T.PlaneGeometry(12, 1.36).rotateY(-heading(LENGTH)).translate(top.x, top.y, top.z),
    banner,
  )
  const fabric = new T.MeshBasicMaterial({
    map: label('REDLINE', '#ffbc18', '#12151a', 5),
    side: T.DoubleSide,
  })
  for (const s of [
    14,
    72,
    131,
    186,
    193,
    202,
    210,
    ...villages.flatMap(([a, b]) => [a - 12, a - 4, b + 3]),
    ...Array.from({ length: 13 }, (_, i) => 3494 + 8 * i),
  ]) {
    for (const side of [-1, 1]) {
      box(s, side * 6, 2.13, 0.047, 4.26, 0.047, dark)
      const b = at(s, side * 6.31, 2.88)
      batch(
        new T.PlaneGeometry(3, 0.68)
          .rotateZ(PI / 2)
          .rotateY(-heading(s) - side * 0.63)
          .translate(b.x, b.y, b.z),
        fabric,
      )
    }
  }
  for (const s of [36, 140, 250]) {
    const x = 6.56
    pole(at(s, x), 0.092, 0.15, 7.65, dark)
    box(s, x, 7.11, 2.25, 0.14, 0.16, dark)
    for (const offset of [-0.86, 0.86]) {
      const start = at(s, x + offset, 7.33),
        end = at(s + 31, x + offset, 7.33)
      pole(at(s, x + offset, 7.15), 0.06, 0.066, 0.22, charcoal)
      const pt = (k: number) =>
        start
          .clone()
          .lerp(end, k)
          .add(v(0, -0.88 * sin(k * PI), 0))
      for (let k = 0; k < 8; k++) link(pt(k / 8), pt((k + 1) / 8), 0.019, charcoal, 4)
    }
  }
  for (const s of [67, 171, 281]) pole(at(s, 6.56), 0.092, 0.15, 7.65, dark)
  for (let s = 500; s < LENGTH; s += 500) {
    const marker = new T.MeshBasicMaterial({
      map: label(LENGTH - s + ' M', '#182226', '#ffca54', 4),
      side: T.DoubleSide,
    })
    box(s, 5.99, 1.37, 0.083, 2.74, 0.083, dark)
    const center = at(s, 6.15, 2.75)
    batch(
      new T.PlaneGeometry(2.46, 0.78)
        .rotateY(-heading(s) - 0.14)
        .translate(center.x, center.y, center.z),
      marker,
    )
  }
  const updateDistricts = landmarks(scene, low)
  for (const [m, geos] of markings) mesh(mergeGeometries(geos), m, true)
  const illuminate = lighting(scene, sun, ambient, low)
  return (s: number, camera: T.Camera, time: number, mode: number, elapsed: number) => {
    if (low) stream(s)
    clock.value = time
    wind(time, s)
    updateDistricts(s)
    dome.position.copy(camera.position)
    sea.position.copy(camera.position)
    // Scale all three axes about the eye so the sampled sea and sky meet
    // at exactly the same angle even while cresting a hill.
    sea.scale.setScalar(Math.max(0.001, (camera.position.y - seaLevel) / -seaLevel))
    beam.material.opacity = 0.56 + 0.43 * cos(time * 2)
    const target = at(s + 12)
    sun.target.position.copy(target)
    const weather = illuminate(s, camera, time, mode, elapsed)
    skyTint.value.copy(weather.tint)
    grey.value = weather.grey
    wet.value = weather.wet
    road.normalScale.setScalar(0.77 - weather.wet * 0.47)
  }
}
