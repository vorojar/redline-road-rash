import { teamJacket, fitBack, legPanels } from './racewear'
import * as T from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { painted } from './paint'

const V = T.Vector3
type Point = [number, number, number]
const { PI, sin, cos } = Math
// Each ring describes station, half width, underside, crown, and the
// upsweep along the edges. The last and first rings close inside the shell.
type Ring = [number, number, number, number, number?]
function fairing(...rings: Ring[]) {
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = []
  const N = 32
  for (const [j, [z, w, bottom, top, rise = 0]] of rings.entries()) {
    for (let i = 0; i <= N; i++) {
      const a = (2 * PI * i) / N
      const h = (x: number) => Math.sign(x) * Math.abs(x) ** 0.62
      const x = h(cos(a)),
        y = h(sin(a))
      pos.push(w * x, (top + bottom) * 0.5 + y * (top - bottom) * 0.5 + rise * x * x, z)
      uv.push(i / N, j / (rings.length - 1))
      const k = j * (N + 1) + i
      if (i && j) idx.push(k - N - 2, k - N - 1, k, k - N - 2, k, k - 1)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  return geo
}
function bead(r: number, ...points: Point[]) {
  return new T.TubeGeometry(
    new T.CatmullRomCurve3(points.map((p) => new V(...p))),
    points.length * 5,
    r,
    7,
    false,
  )
}
function strut(a: Point, b: Point, r: number, end = r) {
  const from = new V(...a),
    to = new V(...b),
    mid = from.clone().lerp(to, 0.5)
  const g = new T.CylinderGeometry(end, r, from.distanceTo(to), 20)
  return g
    .applyQuaternion(
      new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), to.sub(from).normalize()),
    )
    .translate(mid.x, mid.y, mid.z)
}
function shell(x: number, y: number, z: number, w: number, h: number, d: number) {
  return new T.SphereGeometry(1, 24, 16).scale(w, h, d).translate(x, y, z)
}
function batch(parent: T.Object3D, material: T.Material, ...parts: T.BufferGeometry[]) {
  const mesh = new T.Mesh(parts.length === 1 ? parts[0] : mergeGeometries(parts), material)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}
const steel = new T.MeshStandardMaterial({ color: 0xccc8ba, metalness: 0.88, roughness: 0.24 })
const gold = new T.MeshStandardMaterial({ color: 0xffad35, metalness: 0.74, roughness: 0.21 })
const satin = new T.MeshStandardMaterial({ color: 0x151622, roughness: 0.37, metalness: 0.63 })
const ivory = new T.MeshStandardMaterial({ color: 0xfff6d5, roughness: 0.28, metalness: 0.26 })
const foam = new T.MeshStandardMaterial({ color: 0x0e1014, roughness: 0.72 })
const twill = painted(256, 256, (g) => {
  g.fillStyle = '#12151d'
  g.fillRect(0, 0, 256, 256)
  for (let j = 0; j < 32; j++)
    for (let i = 0; i < 32; i++) {
      const vertical = (i + j) % 4 < 2
      for (let k = 0; k < 8; k++) {
        const y = (vertical ? 32 : 16) + Math.round(17 * sin((k * PI) / 8))
        g.fillStyle = 'rgb(' + y + ',' + (y + 2) + ',' + (y + 7) + ')'
        g.fillRect(
          8 * i + (vertical ? k : 0),
          8 * j + (vertical ? 0 : k),
          vertical ? 1 : 8,
          vertical ? 8 : 1,
        )
      }
    }
})
twill.wrapS = twill.wrapT = T.RepeatWrapping
twill.repeat.set(4, 2)
const carbon = new T.MeshPhysicalMaterial({
  map: twill,
  bumpMap: twill,
  bumpScale: 0.00052,
  metalness: 0.4,
  roughness: 0.32,
  clearcoat: 0.68,
  clearcoatRoughness: 0.19,
})
const lacquer = (color: T.Color) =>
  new T.MeshPhysicalMaterial({
    color,
    roughness: 0.22,
    metalness: 0.38,
    clearcoat: 1,
    clearcoatRoughness: 0.106,
  })
export function chassis(body: T.Object3D, tint: T.Color, brake: T.Material) {
  const paint = lacquer(tint)
  const color: T.BufferGeometry[] = [],
    black: T.BufferGeometry[] = [],
    dark: T.BufferGeometry[] = [],
    alloy: T.BufferGeometry[] = [],
    accents: T.BufferGeometry[] = [],
    pins: T.BufferGeometry[] = [],
    led: T.BufferGeometry[] = []
  // Suspended tail with a negative space between the seat and the light bar.
  color.push(
    fairing(
      [0.41, 0.14, 0.793, 0.87],
      [0.55, 0.21, 0.784, 0.951],
      [0.67, 0.215, 0.831, 1.006, 0.023],
      [0.84, 0.195, 0.914, 1.039, 0.033],
      [1.02, 0.171, 0.985, 1.061, 0.039],
      [1.118, 0.15, 1.033, 1.054, 0.046],
      [1.121, 0.001, 1.048, 1.049],
    ),
  )
  black.push(
    fairing(
      [0.405, 0.12, 0.731, 0.817],
      [0.55, 0.192, 0.76, 0.897],
      [0.784, 0.178, 0.848, 0.925, 0.026],
      [0.99, 0.134, 0.92, 1.011, 0.031],
      [1.088, 0.111, 0.965, 1.041, 0.033],
      [1.096, 0.001, 0.997, 0.999],
    ),
  )
  dark.push(
    fairing(
      [0.92, 0.091, 0.936, 1.015],
      [1.06, 0.169, 0.931, 1.044, 0.045],
      [1.134, 0.165, 0.937, 1.04, 0.046],
      [1.144, 0.001, 0.987, 0.989],
    ),
  )
  batch(
    body,
    foam,
    fairing(
      [0.24, 0.11, 0.79, 0.84],
      [0.413, 0.175, 0.817, 0.92],
      [0.549, 0.191, 0.85, 1.005],
      [0.64, 0.18, 0.93, 1.033],
      [0.75, 0.155, 0.998, 1.044],
      [0.79, 0.005, 1.027, 1.028],
    ),
  )
  // Wheel hugger and the linkage under the seat.
  black.push(
    fairing(
      [0.39, 0.082, 0.496, 0.51],
      [0.49, 0.135, 0.608, 0.639],
      [0.633, 0.146, 0.678, 0.715],
      [0.79, 0.148, 0.707, 0.742],
      [0.913, 0.139, 0.676, 0.711],
      [0.955, 0.114, 0.661, 0.673],
      [0.958, 0.002, 0.666, 0.667],
    ),
  )
  const spring: Point[] = []
  for (let i = 0; i <= 90; i++)
    spring.push([
      0.047 * cos(i * 0.48),
      0.491 + i * 0.003,
      0.38 + 0.047 * sin(i * 0.48) + i * 0.0014,
    ])
  accents.push(
    new T.TubeGeometry(new T.CatmullRomCurve3(spring.map((p) => new V(...p))), 124, 0.009, 6),
  )
  alloy.push(strut([0, 0.45, 0.359], [0, 0.791, 0.524], 0.031))
  for (const s of [-1, 1]) {
    pins.push(
      bead(
        0.009,
        [s * 0.204, 0.888, 0.552],
        [s * 0.214, 0.938, 0.668],
        [s * 0.196, 0.994, 0.836],
        [s * 0.171, 1.053, 1.02],
        [s * 0.151, 1.09, 1.112],
      ),
    )
    black.push(
      bead(
        0.011,
        [s * 0.19, 0.819, 0.555],
        [s * 0.193, 0.856, 0.663],
        [s * 0.166, 0.909, 0.79],
        [s * 0.141, 0.966, 0.932],
      ),
    )
    for (let i = 0; i < 3; i++) {
      const z = 0.681 + i * 0.046,
        y = 0.895 + i * 0.016,
        x = s * (0.212 - 0.005 * i)
      dark.push(strut([x, y, z], [x - 0.004 * s, y + 0.039, z + 0.024], 0.007, 0.003))
    }
    for (let j = 0; j < 2; j++) {
      for (let i = 0; i < 16; i++) {
        const t = i / 16
        const diode = (u: number): Point => [
          s * (0.018 + 0.138 * u),
          0.953 + 0.035 * j + 0.068 * u * u,
          1.148 - 0.006 * u,
        ]
        led.push(strut(diode(t), diode(t + 0.052), 0.009 - j * 0.002))
      }
    }
    dark.push(strut([s * 0.075, 0.962, 1.054], [s * 0.061, 0.774, 1.16], 0.014))
    // Twin tapered carbon cans with a titanium lip, heat shield and recessed bore.
    const pipe = (z: number): Point => [
      s * (0.168 + (0.97 - z) * 0.075),
      0.589 + (z - 0.97) * 0.49,
      z,
    ]
    black.push(strut(pipe(0.589), pipe(0.937), 0.079, 0.067))
    alloy.push(strut(pipe(0.929), pipe(0.972), 0.068, 0.056))
    for (const z of [0.614, 0.718, 0.89])
      alloy.push(strut(pipe(z), pipe(z + 0.009), 0.082 - (z - 0.6) * 0.032))
    dark.push(strut(pipe(0.963), pipe(0.974), 0.045))
    alloy.push(strut([s * 0.157, 0.344, 0.803], [s * 0.152, 0.334, 0.835], 0.044))
    dark.push(strut([s * 0.159, 0.333, 0.796], [s * 0.169, 0.45, 0.235], 0.041, 0.063))
    accents.push(strut([s * 0.166, 0.326, 0.79], [s * 0.19, 0.326, 0.79], 0.023))
    alloy.push(
      strut([s * 0.17, 0.496, 0.181], [s * 0.285, 0.385, 0.218], 0.02),
      strut([s * 0.25, 0.385, 0.218], [s * 0.349, 0.385, 0.218], 0.018),
    )
    // Gold brake housings and heel guards.
    color.push(shell(s * 0.131, 0.446, 0.704, 0.027, 0.049, 0.057))
    black.push(shell(s * 0.217, 0.463, 0.272, 0.026, 0.088, 0.096))
    accents.push(strut([s * 0.206, 0.472, 0.262], [s * 0.247, 0.472, 0.262], 0.013))
    for (let i = 0; i < 2; i++) {
      const y = 0.552 + i * 0.106
      color.push(
        bead(
          0.021,
          [s * 0.192, y - 0.041, -0.042],
          [s * 0.252, y + 0.014, -0.149],
          [s * 0.282, y + 0.078, -0.329],
          [s * 0.251, y + 0.109, -0.469],
        ),
      )
    }
  }
  // The moving clip-ons share their steering pivot with the IK hand targets.
  const bars = new T.Group()
  bars.position.set(0, 1.256, -0.43)
  body.add(bars)
  for (const s of [-1, 1]) {
    batch(
      bars,
      satin,
      strut([s * 0.079, 0, 0], [s * 0.241, 0, 0.122], 0.017),
      strut([s * 0.236, 0, 0.122], [s * 0.38, 0, 0.122], 0.023),
    )
    batch(bars, gold, strut([s * 0.379, 0, 0.122], [s * 0.395, 0, 0.122], 0.023))
  }
  batch(body, paint, ...color)
  batch(body, carbon, ...black)
  batch(body, satin, ...dark)
  batch(body, ivory, ...pins)
  batch(body, steel, ...alloy)
  batch(body, gold, ...accents)
  batch(body, brake, ...led)
  return bars
}

// Cross sections are fitted in bone space. U runs around the body, with
// the seam inside the chest. V follows garment length in the rest pose.
type Section = [number, number, number, number?]
function garment(profile: Section[], fold: number) {
  const N = 64,
    H = (profile.length - 1) * 5
  const pos: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  const spline = new T.CatmullRomCurve3(
    profile.map(([y, w, d]) => new V(w, y, d)),
    false,
    'catmullrom',
    0.38,
  )
  for (let j = 0; j <= H; j++) {
    const f = j / H,
      section = spline.getPoint(f)
    const n = Math.min(profile.length - 2, Math.floor(f * (profile.length - 1)))
    const off = T.MathUtils.lerp(
      profile[n][3] ?? 0,
      profile[n + 1][3] ?? 0,
      f * (profile.length - 1) - n,
    )
    for (let i = 0; i <= N; i++) {
      const u = i / N,
        a = (u - 0.5) * 2 * PI
      const crease =
        fold *
        sin(f * PI) *
        (sin(52 * f + sin(3 * a) * 1.34) + 0.45 * sin(81 * f + 5 * a)) *
        (0.26 + 0.74 * sin(a) ** 2)
      const power = (x: number) => Math.sign(x) * Math.abs(x) ** 0.86
      pos.push(
        power(sin(a)) * (section.x + crease),
        section.y,
        off + power(cos(a)) * (section.z + crease),
      )
      uv.push(u, f)
      const k = j * (N + 1) + i
      if (i && j) indices.push(k - N - 2, k - N - 1, k, k - N - 2, k, k - 1)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

const grain = painted(512, 512, (g) => {
  const pixels = g.createImageData(512, 512)
  let seed = 421
  for (let i = 0; i < pixels.data.length; i += 4) {
    seed = Math.imul(seed, 16807) >>> 0
    const l = 76 + (seed % 112)
    pixels.data.set([l, l, l, 255], i)
  }
  g.putImageData(pixels, 0, 0)
  for (let y = 3; y < 512; y += 9)
    for (let x = 3; x < 512; x += 9) {
      g.fillStyle = '#3a3a3a'
      g.fillRect(x + (y % 2) * 4, y, 2, 2)
    }
})
grain.colorSpace = T.NoColorSpace
grain.wrapS = grain.wrapT = T.RepeatWrapping
grain.repeat.set(4, 2)

function armPanels(tint: T.Color) {
  const color = '#' + tint.getHexString(),
    ink = '#101520',
    cream = '#fff2d6'
  const map = painted(512, 512, (g) => {
    g.scale(g.canvas.width / 1200, g.canvas.height / 600)
    const poly = (fill: string, ...points: number[]) => {
      g.fillStyle = fill
      g.beginPath()
      g.moveTo(points[0], points[1])
      for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1])
      g.closePath()
      g.fill()
    }
    const seam = (...points: number[]) => {
      g.save()
      g.beginPath()
      g.moveTo(points[0], points[1])
      for (let i = 2; i < points.length; i += 2) g.lineTo(points[i], points[i + 1])
      for (const [width, shade] of [
        [7, '#090a10bb'],
        [2, '#ffeacba0'],
      ] as const) {
        if (width === 2) g.setLineDash([4, 4])
        g.strokeStyle = shade
        g.lineWidth = width
        g.stroke()
      }
      g.restore()
    }
    g.fillStyle = ink
    g.fillRect(0, 0, 1200, 600)

    g.fillStyle = color
    g.fillRect(0, 0, 1200, 218)
    for (let i = 0; i < 2; i++) {
      const x = i * 600
      poly(cream, x, 194, x + 600, 194, x + 496, 354, x + 160, 305)
      poly(color, x + 150, 284, x + 515, 323, x + 453, 390, x + 225, 347)
      seam(x, 199, x + 170, 306, x + 498, 359, x + 600, 196)
      for (let j = 0; j < 6; j++) {
        g.fillStyle = '#333641'
        g.fillRect(x + 72, 435 + j * 18, 456, 9)
      }
    }
    const shade = g.createLinearGradient(0, 0, 0, 600)
    shade.addColorStop(0, '#08090c80')
    shade.addColorStop(0.24, '#ffffff05')
    shade.addColorStop(0.72, '#10121c0a')
    shade.addColorStop(1, '#070a1088')
    g.fillStyle = shade
    g.fillRect(0, 0, 1200, 600)
  })
  return new T.MeshStandardMaterial({
    map,
    bumpMap: grain,
    bumpScale: 0.00072,
    roughnessMap: grain,
    roughness: 0.98,
    metalness: 0.07,
    side: T.DoubleSide,
  })
}

export function leathers(rider: T.Object3D, tint: T.Color, number: string, index: number) {
  const joint = (name: string) => rider.getObjectByName(name)!
  const spine = joint('spine'),
    waist = joint('lumbar'),
    head = joint('head')
  const paint = lacquer(tint)
  const width = [1.06, 0.96, 1.17, 0.92][index]
  const jacket = garment(
    [
      [-0.043, 0.153, 0.107],
      [0.006, 0.178, 0.137],
      [0.036, 0.178, 0.136],
      [0.062, 0.167, 0.131],
      [0.094, 0.173, 0.134],
      [0.141, 0.171, 0.134],
      [0.226, 0.188, 0.144],
      [0.302, 0.209, 0.15],
      [0.37, 0.228, 0.148],
      [0.409, 0.227, 0.136],
      [0.439, 0.199, 0.122],
      [0.46, 0.151, 0.111],
      [0.478, 0.102, 0.088],
    ],
    0.0021,
  )
  jacket.scale(width, 1, 1)
  // The race hump, scapular pads and waist gathering share the base fabric.
  // Shape the garment in rest space so each feature deforms with the spine.
  const pos = jacket.getAttribute('position'),
    uv = jacket.getAttribute('uv')
  const smooth = T.MathUtils.smoothstep
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i),
      x = pos.getX(i),
      z = pos.getZ(i)
    const a = Math.abs(x)
    const back = smooth(z, 0, 0.09)
    const hump = 0.048 * Math.exp(-((x / 0.091) ** 2 + ((y - 0.377) / 0.093) ** 2))
    const pad = 0.016 * Math.exp(-(((a - 0.129) / 0.056) ** 2 + ((y - 0.33) / 0.063) ** 2))
    const wrinkle =
      0.0045 *
      sin(144 * y + 24 * a + Math.sin(x * 23)) *
      smooth(y, 0.018, 0.074) *
      (1 - smooth(y, 0.09, 0.225))
    const fit = index === 3 ? -0.115 : index === 0 ? 0.076 : index === 2 ? 0.048 : -0.024
    const waist = Math.exp(-(((y - 0.126) / 0.104) ** 2))
    const folds =
      0.004 * sin(92 * y + 6 * sin(13 * x) + 2 * sin(20 * y)) * (1 - smooth(y, 0.21, 0.38))
    pos.setX(i, x * (1 + fit * waist) + folds * x * 4)
    pos.setZ(
      i,
      z * (1 + fit * waist) +
        back * (hump * (index === 1 ? 1 : 0.38) + pad + wrinkle + folds + 0.008),
    )
    uv.setY(i, (y + 0.043) / 0.521)
  }
  jacket.computeVertexNormals()
  fitBack(rider, teamJacket(tint, number, index, grain), jacket)
  batch(
    spine,
    foam,
    garment(
      [
        [0.447, 0.114, 0.102],
        [0.472, 0.117, 0.109],
        [0.496, 0.108, 0.103],
        [0.502, 0.098, 0.09],
      ],
      0.001,
    ),
  )
  batch(
    waist,
    foam,
    garment(
      [
        [-0.027, 0.176, 0.135],
        [0.002, 0.183, 0.142],
        [0.023, 0.184, 0.141],
        [0.028, 0.178, 0.139],
      ],
      0,
    ).scale(width, 1, 1),
  )
  batch(
    spine,
    paint,
    garment(
      [
        [0.472, 0.119, 0.11],
        [0.482, 0.119, 0.109],
      ],
      0,
    ),
  )
  batch(
    waist,
    paint,
    garment(
      [
        [0.001, 0.185, 0.144],
        [0.009, 0.185, 0.144],
      ],
      0,
    ).scale(width, 1, 1),
  )
  const sleeve = armPanels(tint)
  const leather = new T.MeshStandardMaterial({
    color: 0x202430,
    roughness: 0.62,
    bumpMap: grain,
    bumpScale: 0.0006,
  })
  const pants = legPanels(tint, index, grain)
  const bootShell = legPanels(tint, index, grain, true)
  const rim: T.BufferGeometry[] = [],
    vent: T.BufferGeometry[] = []
  for (const k of [-1, 1]) {
    const side = k < 0 ? 'L' : 'R'
    const upper = joint('upper_arm_' + side),
      fore = joint('forearm_' + side),
      wrist = joint('wrist_' + side)
    const thigh = joint('thigh_' + side),
      shin = joint('shin_' + side)
    // Long contoured deltoid panels flow from the collar into the biceps.
    batch(
      upper,
      sleeve,
      garment(
        [
          [-0.08, 0.015, 0.021],
          [-0.064, 0.059, 0.071],
          [-0.032, 0.081, 0.092],
          [0.021, 0.091, 0.101],
          [0.069, 0.088, 0.097],
          [0.116, 0.082, 0.088],
          [0.168, 0.079, 0.089],
          [0.196, 0.076, 0.082],
          [0.23, 0.069, 0.074],
          [0.269, 0.062, 0.066],
          [0.304, 0.059, 0.064],
          [0.333, 0.048, 0.051],
          [0.355, 0.014, 0.019],
        ],
        0.0031,
      ).scale(width, 1, width),
    )
    const plate = garment(
      [
        [-0.047, 0.012, 0.025],
        [-0.022, 0.021, 0.069],
        [0.028, 0.026, 0.08],
        [0.07, 0.024, 0.074],
        [0.116, 0.013, 0.053],
        [0.139, 0.006, 0.014],
      ],
      0.0006,
    )
    plate.rotateZ(k * 0.052).translate(k * 0.071 * width, 0, -0.005)
    batch(upper, carbon, plate)
    const trim: T.BufferGeometry[] = []
    for (let j = 0; j < 3; j++)
      trim.push(
        bead(
          0.0036,
          [k * 0.086 * width, 0.004 + j * 0.021, -0.052],
          [k * 0.097 * width, 0.019 + j * 0.021, -0.016],
          [k * 0.093 * width, 0.009 + j * 0.021, 0.036],
        ),
      )
    batch(upper, index === 3 ? satin : ivory, ...trim)
    batch(
      fore,
      leather,
      garment(
        [
          [-0.046, 0.022, 0.023],
          [-0.021, 0.059, 0.061],
          [0.021, 0.072, 0.069],
          [0.068, 0.076, 0.07],
          [0.105, 0.072, 0.066],
          [0.152, 0.064, 0.057],
          [0.204, 0.053, 0.053],
          [0.221, 0.047, 0.049],
        ],
        0.0027,
      ),
    )
    batch(
      fore,
      paint,
      garment(
        [
          [0.116, 0.071, 0.067],
          [0.126, 0.07, 0.067],
          [0.136, 0.069, 0.065],
        ],
        0,
      ),
    )
    batch(
      wrist,
      carbon,
      garment(
        [
          [0.156, 0.067, 0.061],
          [0.172, 0.067, 0.064],
          [0.211, 0.061, 0.058],
          [0.234, 0.058, 0.054],
        ],
        0.001,
      ),
    )
    const glove: T.BufferGeometry[] = [shell(0, 0.279, 0, 0.06, 0.071, 0.054)]
    const knuckles: T.BufferGeometry[] = []
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.026
      glove.push(shell(x, 0.323, 0.003, 0.016, 0.033, 0.032))
      knuckles.push(shell(x, 0.327, -0.019, 0.014, 0.018, 0.016))
    }
    glove.push(shell(-k * 0.046, 0.296, 0.024, 0.023, 0.044, 0.024))
    batch(wrist, foam, ...glove)
    batch(
      wrist,
      paint,
      garment(
        [
          [0.181, 0.069, 0.066],
          [0.199, 0.067, 0.063],
        ],
        0,
      ),
      ...knuckles,
    )
    batch(
      thigh,
      pants,
      garment(
        [
          [0.042, 0.085, 0.088],
          [0.105, 0.113, 0.116],
          [0.21, 0.108, 0.108],
          [0.286, 0.095, 0.099],
          [0.33, 0.086, 0.093],
          [0.37, 0.079, 0.08],
          [0.425, 0.074, 0.075],
          [0.456, 0.058, 0.062],
        ],
        0.003,
      ),
    )
    batch(
      thigh,
      paint,
      bead(
        0.012,
        [k * 0.103, 0.097, -0.045],
        [k * 0.111, 0.225, -0.014],
        [k * 0.091, 0.31, -0.012],
        [k * 0.081, 0.374, -0.008],
      ),
    )
    batch(
      shin,
      carbon,
      shell(k * 0.06, 0.016, 0.021, 0.049, 0.085, 0.079),
      shell(0, 0.416, -0.044, 0.07, 0.061, 0.052),
    )
    batch(
      shin,
      paint,
      shell(k * 0.092, 0.022, 0.022, 0.023, 0.06, 0.047),
      garment(
        [
          [0.218, 0.084, 0.087],
          [0.247, 0.085, 0.084],
        ],
        0,
      ),
    )
    batch(
      shin,
      bootShell,
      garment(
        [
          [0.111, 0.081, 0.085],
          [0.155, 0.087, 0.092],
          [0.206, 0.086, 0.088],
          [0.25, 0.078, 0.084],
          [0.307, 0.073, 0.071],
          [0.37, 0.069, 0.065],
          [0.42, 0.063, 0.069],
        ],
        0.002,
      ),
    )
    batch(
      shin,
      ivory,
      garment(
        [
          [0.248, 0.085, 0.085],
          [0.26, 0.084, 0.084],
        ],
        0,
      ),
      strut([k * 0.066, 0.401, 0], [k * 0.075, 0.401, 0], 0.026),
    )
    const boot = joint('boot_' + side)
    // The articulated heel stays planted independently of the knee angle.
    batch(
      boot,
      carbon,
      garment(
        [
          [-0.096, 0.064, 0.06, 0.019],
          [-0.081, 0.078, 0.07, 0.017],
          [-0.052, 0.08, 0.07, 0.019],
          [-0.013, 0.073, 0.068, 0.016],
          [0.023, 0.061, 0.056, 0.009],
        ],
        0.0008,
      ),
    )
    batch(
      boot,
      paint,
      bead(
        0.005,
        [-0.074, -0.057, 0.042],
        [-0.057, -0.046, 0.079],
        [0, -0.037, 0.092],
        [0.057, -0.046, 0.079],
        [0.074, -0.057, 0.042],
      ),
    )
    const ribs: T.BufferGeometry[] = []
    for (let j = 0; j < 3; j++)
      ribs.push(
        bead(
          0.003,
          [-0.049, -0.063 - j * 0.009, 0.076],
          [0, -0.056 - j * 0.009, 0.09],
          [0.049, -0.063 - j * 0.009, 0.076],
        ),
      )
    batch(boot, satin, ...ribs)
    rim.push(strut([k * 0.126, 0.165, -0.025], [k * 0.14, 0.165, -0.025], 0.022))
    vent.push(
      strut([k * 0.137, 0.165, -0.025], [k * 0.143, 0.165, -0.025], 0.014),
      bead(0.007, [k * 0.072, 0.249, -0.07], [k * 0.076, 0.274, 0.001], [k * 0.063, 0.27, 0.068]),
    )
    for (let j = 0; j < 3; j++)
      vent.push(
        bead(
          0.0036,
          [k * 0.093, 0.144 + j * 0.013, 0.089],
          [k * 0.072, 0.142 + j * 0.013, 0.12],
          [k * 0.046, 0.136 + j * 0.013, 0.135],
        ),
      )
  }
  batch(head, steel, ...rim)
  batch(
    head,
    carbon,
    ...vent,
    fairing(
      [0.084, 0.099, 0.218, 0.256],
      [0.122, 0.098, 0.213, 0.251],
      [0.15, 0.087, 0.217, 0.235],
      [0.161, 0.06, 0.224, 0.229],
      [0.162, 0.001, 0.226, 0.227],
    ),
  )
  batch(head, ivory, bead(0.003, [-0.081, 0.229, 0.154], [0, 0.227, 0.162], [0.081, 0.229, 0.154]))
}

// A fitted, moving outer layer for each silhouette. The free sections are
// articulated in their parent's local space, so orbit and replay agree.
export function signature(rider: T.Object3D, index: number, tint: T.Color) {
  const spine = rider.getObjectByName('spine')!,
    head = rider.getObjectByName('head')!
  const trim = lacquer(tint)
  const cloth = new T.MeshStandardMaterial({
    color: 0x21232a,
    roughness: 0.8,
    bumpMap: grain,
    bumpScale: 0.0014,
  })
  const flutter: { node: T.Group; side: number; phase: number }[] = []
  const strap = (
    parent: T.Object3D,
    x: number,
    y: number,
    z: number,
    side: number,
    hair = false,
  ) => {
    let last = parent
    for (let i = 0; i < (hair ? 7 : 3); i++) {
      const link = new T.Group()
      link.position.set(i ? 0 : x, i ? -0.048 : y, i ? 0 : z)
      last.add(link)
      flutter.push({ node: link, side, phase: i })
      if (hair) {
        const radius = 0.024 - i * 0.0024
        const strands = []
        for (let j = 0; j < 3; j++) {
          const a = (j * 2 * PI) / 3 + i * 0.95
          strands.push(
            strut(
              [radius * cos(a), 0, radius * sin(a)],
              [radius * cos(a + 0.95), -0.052, radius * sin(a + 0.95)],
              radius * 0.83,
              radius * 0.73,
            ),
          )
        }
        batch(
          link,
          new T.MeshStandardMaterial({
            color: i === 0 || i === 5 ? 0xd48e32 : 0x522412,
            roughness: 0.48,
          }),
          ...strands,
        )
      } else {
        batch(
          link,
          i === 2 ? trim : cloth,
          new T.BoxGeometry(0.031, 0.051, 0.007).translate(0, -0.024, 0),
        )
      }
      last = link
    }
  }
  if (index === 0) {
    // A folded storm collar with a stitched lip, asymmetric leather sling.
    batch(
      spine,
      cloth,
      garment(
        [
          [0.327, 0.067, 0.046, 0.164],
          [0.36, 0.14, 0.073, 0.132],
          [0.416, 0.197, 0.11, 0.102],
          [0.458, 0.175, 0.119, 0.063],
          [0.485, 0.134, 0.116, 0.016],
        ],
        0.006,
      ),
    )
    for (const side of [-1, 1]) {
      batch(
        spine,
        satin,
        bead(
          0.006,
          [side * 0.168, 0.446, 0.122],
          [side * 0.127, 0.393, 0.19],
          [side * 0.036, 0.355, 0.214],
          [0, 0.349, 0.211],
        ),
      )
      const arm = rider.getObjectByName('upper_arm_' + (side < 0 ? 'L' : 'R'))!
      batch(
        arm,
        cloth,
        garment(
          [
            [-0.042, 0.069, 0.079],
            [0.02, 0.105, 0.108],
            [0.115, 0.097, 0.096],
            [0.195, 0.081, 0.083],
          ],
          0.004,
        ),
      )
      batch(
        arm,
        trim,
        ...[0.095, 0.124].map((y) =>
          garment(
            [
              [y, 0.101, 0.101],
              [y + 0.012, 0.1, 0.099],
            ],
            0.001,
          ),
        ),
      )
    }
    strap(spine, 0.162, 0.399, 0.158, 1)
  } else if (index === 1) {
    // A long vented aero cowl, with twin fins on the carbon helmet.
    batch(
      spine,
      carbon,
      garment(
        [
          [0.162, 0.01, 0.019, 0.144],
          [0.27, 0.066, 0.062, 0.158],
          [0.389, 0.093, 0.093, 0.154],
          [0.455, 0.079, 0.068, 0.143],
          [0.474, 0.032, 0.02, 0.127],
        ],
        0.0006,
      ),
    )
    for (const side of [-1, 1]) {
      batch(
        spine,
        trim,
        bead(
          0.009,
          [0, 0.175, 0.16],
          [side * 0.048, 0.264, 0.203],
          [side * 0.072, 0.371, 0.217],
          [side * 0.059, 0.449, 0.188],
        ),
      )
      batch(
        head,
        trim,
        fairing(
          [0.023, 0.013, 0.239, 0.266],
          [0.144, 0.021, 0.218, 0.252],
          [0.197, 0.003, 0.222, 0.232],
        ).translate(side * 0.069, 0, 0),
      )
    }
    batch(
      spine,
      satin,
      ...Array.from({ length: 5 }, (_, j) =>
        strut([-0.04, 0.34 + j * 0.015, 0.242], [0.04, 0.34 + j * 0.015, 0.242], 0.004),
      ),
    )
  } else if (index === 2) {
    // Overlapping back plates and broad shoulder cups.
    for (let i = 0; i < 6; i++) {
      const w = 0.106 + i * 0.012,
        y = 0.094 + i * 0.053,
        z = 0.158 + i * 0.008
      const bone = rider.getObjectByName(i < 2 ? 'lumbar' : i < 4 ? 'thorax' : 'spine')!
      batch(bone, satin, shell(0, y, z, w, 0.056, 0.034))
      batch(
        bone,
        trim,
        bead(0.006, [-w * 0.88, y, z + 0.016], [0, y - 0.032, z + 0.033], [w * 0.88, y, z + 0.016]),
      )
    }
    for (const k of [-1, 1]) {
      const arm = rider.getObjectByName('upper_arm_' + (k < 0 ? 'L' : 'R'))!
      batch(arm, carbon, shell(k * 0.019, 0.043, 0, 0.128, 0.144, 0.129))
      batch(arm, trim, shell(k * 0.056, 0.031, 0, 0.103, 0.109, 0.122))
      batch(arm, steel, ...[-1, 1].map((z) => shell(k * 0.131, 0.021, z * 0.083, 0.01, 0.01, 0.01)))
      batch(head, satin, shell(k * 0.134, 0.142, 0.014, 0.023, 0.065, 0.055))
    }
  } else {
    batch(head, foam, shell(0, 0.09, 0.129, 0.058, 0.044, 0.041))
    strap(head, 0, 0.104, 0.155, 1, true)
    for (const side of [-1, 1]) {
      batch(
        spine,
        ivory,
        bead(
          0.009,
          [0, 0.144, 0.149],
          [side * 0.136, 0.333, 0.158],
          [side * 0.151, 0.406, 0.11],
          [side * 0.091, 0.467, 0.068],
        ),
      )
    }
  }
  return (time: number, speed: number, bank: number) => {
    const wind = Math.min(1, Math.abs(speed) / 42)
    for (const { node, side, phase: i } of flutter) {
      node.rotation.x =
        (i === 0 ? -0.89 - wind * 0.72 : 0.09) + wind * 0.085 * sin(time * 12 - i * 0.93)
      node.rotation.z =
        side * (i === 0 ? 0.13 : 0) +
        bank * 0.12 +
        (0.021 + 0.061 * wind) * sin(time * 7 - i * 0.64)
    }
  }
}

export function roadster(root: T.Object3D, model: number, color: T.Color, brake: T.Material) {
  const paint = lacquer(color)
  const sport = model === 1
  const z = sport ? 0.97 : 1.14
  for (const k of [-1, 1]) {
    const tail = (x: number, y: number, d: number): Point => [k * x, y, d]
    if (sport) {
      batch(
        root,
        carbon,
        fairing(
          [0.42, 0.12, 0.76, 0.81],
          [0.57, 0.206, 0.74, 0.89],
          [0.88, 0.169, 0.8, 0.967],
          [1.015, 0.05, 0.88, 0.925],
        ).translate(k * 0.025, 0, 0),
      )
      batch(
        root,
        paint,
        bead(
          0.018,
          tail(0.202, 0.805, 0.52),
          tail(0.199, 0.891, 0.728),
          tail(0.145, 0.955, 0.915),
          tail(0.04, 0.92, 1.012),
        ),
      )
      batch(
        root,
        brake,
        bead(
          0.019,
          tail(0.158, 0.888, 0.948),
          tail(0.117, 0.896, 0.989),
          tail(0.028, 0.914, 1.026),
        ),
      )
      batch(
        root,
        satin,
        bead(0.02, tail(0.22, 0.78, 0.4), tail(0.29, 0.53, 0.09), tail(0.289, 0.36, -0.156)),
      )
    } else {
      batch(root, carbon, shell(k * 0.234, 0.696, 0.788, 0.086, 0.147, 0.288))
      batch(root, paint, shell(k * 0.236, 0.776, 0.79, 0.096, 0.099, 0.291))
      batch(
        root,
        steel,
        bead(
          0.012,
          tail(0.314, 0.641, 0.559),
          tail(0.326, 0.625, 0.883),
          tail(0.229, 0.634, 1.103),
        ),
      )
      batch(root, brake, strut(tail(0.19, 0.768, 1.077), tail(0.28, 0.768, 1.065), 0.016))
    }
    batch(root, steel, strut(tail(0.104, 0.817, z - 0.14), tail(0.07, 0.68, z + 0.073), 0.009))
  }
  batch(root, satin, new T.BoxGeometry(0.18, 0.092, 0.015).translate(0, 0.68, z + 0.08))
  return new T.Group()
}
