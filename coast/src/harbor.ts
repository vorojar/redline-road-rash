import type { Assets } from './assets'
import * as T from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { positionLocal, sin, uniform, vec3, uv } from 'three/tsl'
import { at, grade, heading } from './road'
import { label, light, yellowLight } from './paint'

import {
  streets,
  onBridge,
  covered,
  pennants,
  LENGTH,
  junction,
  shopOffset,
  shops,
  palmSites,
  inTown,
  planters,
  coastPalms,
} from './layout.ts'
export { inTown } from './layout.ts'
const { PI, cos } = Math
export const setback = (s: number) =>
  Math.max(
    ...streets.map(([start, end]) => T.MathUtils.smoothstep(Math.min(s - start, end - s), -12, 0)),
  )

function tile(g: T.BufferGeometry, index: number) {
  const uv = g.attributes.uv
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(
      i,
      (index % 2) * 0.5 + 0.004 + uv.getX(i) * 0.492,
      (index < 2 ? 0.5 : 0) + 0.004 + uv.getY(i) * 0.492,
    )
  }
  return g
}
export async function harbor(scene: T.Scene, low: boolean, assets: Assets) {
  const [port, garden, districts] = await Promise.all(
    ['port', 'garden', 'districts'].map((name) => assets.texture(name + '.webp')),
  )
  for (const map of [port, garden, districts]) {
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = low ? 4 : 8
  }
  const stucco = new T.MeshStandardMaterial({
    map: port,
    emissiveMap: port,
    emissive: 0x754327,
    roughness: 0.86,
  })
  const facade = new T.MeshStandardMaterial({
    map: districts,
    emissiveMap: districts,
    emissive: 0x744935,
    roughness: 0.71,
  })
  const leaves = new T.MeshStandardMaterial({
    map: garden,
    emissiveMap: garden,
    emissive: 0x797562,
    side: T.DoubleSide,
    alphaTest: 0.42,
    roughness: 0.8,
  })
  const solid = (color: number) => new T.MeshStandardMaterial({ color, roughness: 0.77 })
  const iron = solid(0x253239),
    tileRed = solid(0x9f4429),
    sand = solid(0xe3c9a1),
    stone = solid(0xb2a393),
    bark = solid(0x715439)
  const awnings = [solid(0xb02315), solid(0x0b6763), solid(0xe39729), solid(0x243846)]
  const lamp = new T.MeshBasicMaterial({ color: 0xffdc96, toneMapped: false })
  const batch = new Map<T.Material, T.BufferGeometry[]>()
  // Build each high-detail shop and palm once. Only the transforms in the
  // visible stretch of road are sent to the GPU as the player advances.
  let prototype: Map<T.Material, T.BufferGeometry[]> | undefined
  const activeModels: ((station: number) => void)[] = []
  type Placement = { s: number; matrix: T.Matrix4 }
  function place(
    s: number,
    x: number,
    h: number,
    angle: number,
    w: number,
    height: number,
    d: number,
  ) {
    const matrix = new T.Matrix4().makeRotationY(angle).scale(new T.Vector3(w, height, d))
    matrix.setPosition(at(s, x, h))
    return { s, matrix }
  }
  function repeat(build: () => void, locations: Placement[]) {
    prototype = new Map()
    build()
    const models: T.InstancedMesh[] = []
    for (const [mat, parts] of prototype) {
      const instance = new T.InstancedMesh(mergeGeometries(parts), mat, locations.length)
      instance.frustumCulled = false
      instance.castShadow = mat !== lamp && (!low || mat !== leaves)
      instance.receiveShadow = true
      instance.instanceMatrix.setUsage(T.DynamicDrawUsage)
      models.push(instance)
      scene.add(instance)
    }
    prototype = undefined
    activeModels.push((station) => {
      const nearby = locations.filter(
        (p) => p.s >= station - 145 && p.s <= station + (low ? 270 : 405),
      )
      for (const model of models) {
        model.count = nearby.length
        model.visible = model.count > 0
        nearby.forEach((p, i) => model.setMatrixAt(i, p.matrix))
        model.instanceMatrix.needsUpdate = true
      }
    })
  }

  function add(g: T.BufferGeometry, m: T.Material, base: T.Vector3, yaw: number) {
    g.rotateY(yaw).translate(base.x, base.y, base.z)
    const parts = prototype ?? batch
    if (!parts.has(m)) parts.set(m, [])
    parts.get(m)!.push(g.index ? g.toNonIndexed() : g)
  }
  function cube(w: number, h: number, d: number, x = 0, y = 0, z = 0) {
    return new T.BoxGeometry(w, h, d).translate(x, y, z)
  }
  function bush(p: T.Vector3, i: number, w: number, h: number, yaw: number) {
    for (let n = 0; n < 3; n++)
      add(
        tile(new T.PlaneGeometry(w, h), i).translate(0, h * 0.43, 0),
        leaves,
        p,
        yaw + (n * PI) / 3,
      )
  }
  // Each facade is built in a local frame facing the street (+Z).
  const signs = ['OSTERIA', 'CAFFÈ', 'GELATO', 'PORTO'].map(
    (s, i) =>
      new T.MeshBasicMaterial({
        map: label(s, '#ffe1a2', ['#742417', '#004848', '#904135', '#162d42'][i], 4),
      }),
  )
  function districtShop(i: number) {
    const base = new T.Vector3()
    const piece = (geo: T.BufferGeometry, mat: T.Material) => add(geo, mat, base, 0)
    const city = i >= 6 || i === 2
    const villa = i >= 3 && i < 6
    const wall = cube(10, 10.26, 7.32, 0, 4.87, -3.66)
    const uv = wall.attributes.uv
    for (let n = 0; n < uv.count; n++)
      uv.setXY(
        n,
        ((i % 3) + 0.013 + uv.getX(n) * 0.974) / 3,
        (2 - Math.floor(i / 3) + 0.012 + uv.getY(n) * 0.976) / 3,
      )
    piece(wall, facade)
    piece(cube(10.22, 0.24, 7.82, 0, 10, -3.65), city ? iron : sand)
    piece(cube(10, 0.21, 0.29, 0, 0.065, 0.035), stone)
    if (city) {
      for (const x of [-4.9, 4.9]) piece(cube(0.24, 10, 0.35, x, 5, 0.04), i === 8 ? sand : iron)
      for (const y of [3.37, 6.66, 9.82]) {
        piece(cube(10, 0.14, 0.55, 0, y, 0.18), iron)
        if (i !== 6) piece(cube(9.4, 0.039, 0.07, 0, y - 0.045, 0.46), lamp)
      }
      if (i === 8) {
        for (const y of [2.76, 2.96, 3.16]) {
          piece(cube(7.7, 0.12, 1.63, 0, y, 0.79), iron)
          piece(cube(7.65, 0.043, 0.085, 0, y, 1.62), lamp)
        }
      }
      return
    }
    for (const x of [-4.72, 4.72]) {
      piece(cube(0.11, 9.97, 0.15, x, 5, 0.105), villa ? sand : iron)
      piece(cube(0.23, 0.41, 0.25, x, 2.63, 0.29), lamp)
      piece(cube(0.32, 0.1, 0.32, x, 2.86, 0.29), iron)
    }
    if (villa) {
      for (const x of [-3.28, 0, 3.28]) {
        if (i !== 4)
          piece(cube(2.48, 0.12, 1.11, x, 3.02, 0.5).rotateX(0.038), i === 3 ? sand : tileRed)
        for (const y of [4.05, 6.81]) {
          piece(cube(2.08, 0.15, 0.81, x, y, 0.32), sand)
          piece(cube(2, 0.063, 0.056, x, y + 0.72, 0.69), iron)
          for (let j = -4; j <= 4; j++)
            piece(cube(0.039, 0.72, 0.045, x + j * 0.24, y + 0.36, 0.69), iron)
          if (y < 6)
            piece(tile(new T.PlaneGeometry(1.9, 0.94), i % 4).translate(x, y + 0.86, 0.75), leaves)
        }
      }
    } else {
      piece(cube(10, 0.2, 1.36, 0, 4.01, 0.61), awnings[1])
      for (const x of [-3.2, -1.6, 0, 1.6, 3.2])
        piece(cube(0.08, 0.77, 0.084, x, 3.78, 0.57).rotateX(0.11), iron)
      for (const x of [-4.19, 4.19])
        piece(new T.TorusGeometry(0.41, 0.106, 7, 26).translate(x, 3.25, 0.18), awnings[0])
    }
  }
  function shop(s: number, i: number, side: number, width: number, height: number) {
    const yaw = 0
    const base = new T.Vector3()
    const piece = (g: T.BufferGeometry, m: T.Material) => add(g, m, base, yaw)
    piece(tile(cube(width, height + 1, 7.3, 0, height * 0.5 - 0.5, -3.65), i), stucco)
    piece(cube(width + 0.43, 0.25, 7.98, 0, height, -3.65), tileRed)
    piece(cube(width + 0.22, 0.18, 7.63, 0, height - 0.24, -3.65), sand)
    piece(cube(width, 0.26, 0.16, 0, 0.1, 0), stone)
    const line = (height + 1) * 0.48 - 1
    piece(cube(width, 0.16, 0.27, 0, line, 0), sand)
    for (const row of [0.514, 0.751]) {
      const y = (height + 1) * row - 1
      const w = width * 0.68
      piece(cube(w, 0.14, 0.86, 0, y, 0.38), stone)
      piece(cube(w, 0.056, 0.05, 0, y + 0.82, 0.77), iron)
      piece(cube(w, 0.038, 0.05, 0, y + 0.19, 0.77), iron)
      const count = low ? 13 : 25
      for (let k = 0; k <= count; k++)
        piece(cube(0.032, 0.82, 0.032, w * (k / count - 0.5), y + 0.41, 0.77), iron)
      for (const dir of [-1, 1]) {
        piece(cube(0.04, 0.06, 0.8, w * 0.5 * dir, y + 0.82, 0.4), iron)
        const x = dir * w * 0.33
        piece(cube(1, 0.24, 0.25, x, y + 0.77, 0.89), tileRed)
        piece(tile(new T.PlaneGeometry(1.62, 1.13), 1).translate(x, y + 1.03, 1.04), leaves)
      }
    }
    const h = (height + 1) * 0.354 - 1
    const unit = (width * 0.82) / 23
    for (let k = -11; k <= 11; k++) {
      const m = k % 2 ? sand : awnings[i]
      piece(
        new T.BoxGeometry(unit + 0.002, 0.064, 1.43).rotateX(0.34).translate(k * unit, h, 0.64),
        m,
      )
      piece(cube(unit + 0.002, 0.24, 0.049, k * unit, h - 0.34, 1.31), m)
    }
    const edge = -side * (width * 0.5 - 0.39)
    piece(cube(0.065, 0.065, 1.98, edge, line + 0.32, 0.92), iron)
    piece(cube(0.13, 0.54, 1.61, edge, line - 0.06, 1.04), iron)
    piece(
      new T.PlaneGeometry(1.56, 0.42)
        .rotateY((side * PI) / 2)
        .translate(edge + side * 0.068, line - 0.06, 1.04),
      signs[i],
    )
    for (const dir of [-1, 1]) {
      const x = dir * (width * 0.5 - 0.43)
      piece(cube(0.24, 0.57, 0.28, x, 2.15, 0.23), lamp)
      piece(cube(0.34, 0.12, 0.37, x, 2.46, 0.23), iron)
      piece(cube(0.28, 0.11, 0.34, x, 1.85, 0.23), iron)
    }
  }
  const style = (s: number, id: number) => {
    if (s < 50) return id
    if (s < 165) return 4 + (id % 3)
    if (s < 270) return 7 + (id % 3)
    if (s < 850) return 4 + [0, 1, 2, 0][id]
    if (s < 1800) return 7 + (id % 3)
    if (s < 2800) return 4 + [2, 6, 7, 6][id]
    if (s < 3300) return 7 + (id % 3)
    return 4 + [8, 7, 8, 2][id]
  }
  for (let i = 0; i < 13; i++) {
    repeat(
      () => (i < 4 ? shop(0, i, 1, 10, 10) : districtShop(i - 4)),
      shops
        .filter(([s, id]) => style(s, id) === i)
        .map(([s, , w, h]) =>
          place(s, shopOffset(s), 0.14, -heading(s) - PI / 2, w / 10, h / 10, 1),
        ),
    )
  }
  // Keep the marina entrance clear of bollards.
  for (const [start, end] of streets)
    for (let s = start; s < end; s++) {
      const exit = Math.abs(s + 0.5 - junction) < 3.5
      const slab = (g: T.BufferGeometry, m: T.Material, x: number, y: number) =>
        add(g.rotateX(Math.atan(grade(s))), m, at(s + 0.5, x, y), -heading(s + 0.5))
      slab(cube(12, 0.74, 1.52), exit ? iron : stone, 11.81, exit ? -0.36 : -0.25)
      if (!exit) slab(cube(0.34, 0.24, 1.13), s % 5 === 0 ? tileRed : sand, 5.79, 0.035)
      if (!exit && s % 3 === 0) {
        slab(new T.CylinderGeometry(0.081, 0.118, 1.06, 8), iron, 5.85, 0.57)
        slab(new T.CylinderGeometry(0.093, 0.093, 0.095, 8), lamp, 5.85, 0.93)
      }
    }
  const turn = at(junction, 17.8),
    a = -heading(junction)
  add(cube(12, 0.45, 6.4, 1, -0.24), iron, turn, a)
  for (let n = -5; n < 6; n += 2) add(cube(1.16, 0.02, 0.125, n, 0.035), sand, turn, a)
  add(cube(1.2, 6.4, 8, 5, 2.6), stone, turn, a)
  add(cube(0.1, 4.8, 6, 4.36, 2.38), solid(0x0d0e14), turn, a)
  for (const dir of [-1, 1]) add(cube(0.45, 0.21, 5.92, 4, 4.8, dir * 0.09), lamp, turn, a)
  for (let i = 0; i < 5; i++) add(cube(0.49, 0.021, 4, 0.78 * i - 10, 0.04), sand, turn, a)
  const marina = new T.MeshBasicMaterial({ map: label('MARINA  →', '#ffffde', '#13525a', 4) })
  add(cube(0.072, 2.94, 0.069), iron, at(115, 6.39, 1.47), a)
  add(new T.PlaneGeometry(2.1, 0.55), marina, at(115, 6.39, 2.78), a - 0.23)
  function palm(s: number, x: number, h: number) {
    const p = at(s, x, 0.03),
      yaw = -heading(s)
    const lean = 0.095 * cos(s)
    add(
      new T.CylinderGeometry(0.108, 0.235, h, 10).translate(0, h / 2, 0).rotateZ(lean),
      bark,
      p,
      yaw,
    )
    for (let i = 0; i < 18; i++)
      add(
        new T.CylinderGeometry(0.167, 0.124, 0.096, 9)
          .translate(0, h * (0.54 + 0.025 * i), 0)
          .rotateZ(lean),
        bark,
        p,
        yaw,
      )
    const crown = new T.Vector3(0, h, 0)
      .applyAxisAngle(new T.Vector3(0, 0, 1), lean)
      .applyAxisAngle(new T.Vector3(0, 1, 0), yaw)
      .add(p)
    for (let k = 0; k < (low ? 11 : 17); k++) {
      const w = 2.25 + 0.61 * cos(s + k * 1.2)
      const leaf = tile(new T.PlaneGeometry(w, w * 0.92, 10, 2), 0).translate(w * 0.5, 0, 0)
      const pos = leaf.attributes.position
      for (let n = 0; n < pos.count; n++) {
        const u = pos.getX(n) / w
        pos.setY(n, pos.getY(n) + u * (1.05 - 1.14 * u))
      }
      leaf.computeVertexNormals()
      add(leaf.rotateX(cos(k) * 0.72).rotateZ((k % 3) * 0.49 - 0.54), leaves, crown, k * 2.4 + s)
    }
  }
  const palms = [...palmSites.map((s) => [s, 6.72]), ...coastPalms.map((s) => [s, -6.55])]
  repeat(
    () => palm(0, 0, 6),
    palms.map(([s, x]) => {
      const w = 0.86 + 0.26 * cos(s)
      return place(s, x, 0, s * 2.4, w, 1 + 0.21 * cos(s * 0.78), w)
    }),
  )
  for (let s = 1; s < LENGTH + 50; s += low ? 3.6 : 2.3) {
    if (onBridge(s) || covered(s)) continue
    bush(at(s, -6.64, -0.18), s % 9 > 5 ? 3 : 2, 2.7, 1.42 + 0.54 * cos(s), -heading(s))
    if (!inTown(s)) bush(at(s, 6.43, 0.01), s % 8 < 4 ? 3 : 1, 2.69, 2.06, -heading(s))
  }
  for (const s of planters) {
    add(cube(0.72, 0.51, 1.7), tileRed, at(s, 6.53, 0.33), -heading(s))
    bush(at(s, 6.53, 0.54), 1, 1.92, 1.63, -heading(s))
  }
  for (const dir of [-1, 1]) {
    add(
      cube(14.4, 1.21, 0.35),
      stone,
      at(junction, 15.12, 0.56 + dir * 0.04).add(at(junction + dir * 3.35).sub(at(junction))),
      a,
    )
  }
  // Shared wind shader bends only the free bottom point of each pennant.
  const time = uniform(0)
  const flags = new T.MeshStandardNodeMaterial({ vertexColors: true, side: T.DoubleSide })
  flags.positionNode = positionLocal.add(
    vec3(
      0,
      0,
      sin(positionLocal.x.mul(2.4).add(time.mul(3)))
        .mul(0.23)
        .mul(uv().y),
    ),
  )
  const triangles: number[] = [],
    colors: number[] = [],
    uvs: number[] = []
  for (const s of pennants) {
    for (const dir of [-1, 1])
      add(new T.CylinderGeometry(0.043, 0.096, 6.9, 7), iron, at(s, dir * 6.32, 3.45), 0)
    const pt = (x: number) => at(s, x, 5.28 + 0.038 * x * x)
    for (let j = -9; j <= 8; j++) {
      const x = j * 0.7,
        p = pt(x),
        q = pt(x + 0.7)
      add(
        new T.CylinderGeometry(0.017, 0.017, p.distanceTo(q), 4).applyQuaternion(
          new T.Quaternion().setFromUnitVectors(
            new T.Vector3(0, 1, 0),
            q.clone().sub(p).normalize(),
          ),
        ),
        iron,
        p.clone().lerp(q, 0.5),
        0,
      )
      add(new T.SphereGeometry(0.076, 6, 4), lamp, p, 0)
      if (s < 250 && j % 4 === 0 && !low)
        light(scene, yellowLight, 0.72, 0.72, 0.49).position.copy(p)
      triangles.push(
        ...pt(x + 0.08).toArray(),
        ...pt(x + 0.62).toArray(),
        ...pt(x + 0.35)
          .add(new T.Vector3(0.05, -0.64, 0.09))
          .toArray(),
      )
      const rgb = new T.Color([0xe73416, 0xffcc48, 0xfff1c6, 0x098187][(j + s) % 4]).toArray()
      colors.push(...rgb, ...rgb, ...rgb)
      uvs.push(0, 0, 1, 0, 0.5, 1)
    }
  }
  const cloth = new T.BufferGeometry()
  cloth.setAttribute('position', new T.Float32BufferAttribute(triangles, 3))
  cloth.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  cloth.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  cloth.computeVertexNormals()
  const bunting = new T.Mesh(cloth, flags)
  bunting.castShadow = true
  scene.add(bunting)
  for (const [mat, parts] of batch) {
    const mesh = new T.Mesh(mergeGeometries(parts), mat)
    mesh.castShadow = mat !== lamp && (!low || mat !== leaves)
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  // The sheltered bay sits below the cliff road, at the panorama's sea level.
  const sails = new T.MeshStandardMaterial({
    color: 0xffeed9,
    side: T.DoubleSide,
    emissive: 0x61442c,
  })
  const yachts = [
    [-24, -84],
    [-55, -130],
    [5, -194],
    [-18, -221],
    ...Array.from({ length: 14 }, (_, i) => {
      const point = at(404 + i * 16, -30 - 11 * (i % 3))
      return [point.x, point.z]
    }),
  ].map(([x, z], i) => {
    const yacht = new T.Group()
    yacht.position.set(x, -17.75, z)
    const hull = new T.SphereGeometry(1, 12, 6, 0, 2 * PI, PI * 0.5, PI * 0.5).scale(5.1, 1.51, 1.2)
    const sail = new T.BufferGeometry().setAttribute(
      'position',
      new T.Float32BufferAttribute(
        [0, 1, 0, 0, 11, 0, -4.4, 1.1, 0.35, 0.28, 1.15, 0, 4.7, 0.85, 0.29, 0.28, 8.23, 0],
        3,
      ),
    )
    sail.computeVertexNormals()
    yacht.add(
      new T.Mesh(hull, i % 2 ? tileRed : iron),
      new T.Mesh(sail, sails),
      new T.Mesh(new T.CylinderGeometry(0.043, 0.12, 12, 6).translate(0, 6, 0), bark),
    )
    scene.add(yacht)
    return yacht
  })
  let previous = -Infinity
  return (t: number, station: number) => {
    if (Math.abs(previous - station) > 12) {
      previous = station
      for (const update of activeModels) update(station)
    }
    time.value = t
    for (const [i, yacht] of yachts.entries()) {
      yacht.position.y = -17.75 + 0.24 * cos(t * 1.6 + i)
      yacht.rotation.set(0.08 * cos(t + i), -0.6 + i * 0.39, 0.06 * cos(t * 1.4 + i))
    }
  }
}
