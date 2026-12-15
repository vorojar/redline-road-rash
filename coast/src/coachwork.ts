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
    .applyQuaternion(new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), to.sub(from).normalize()))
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
    spring.push([0.047 * cos(i * 0.48), 0.491 + i * 0.003, 0.38 + 0.047 * sin(i * 0.48) + i * 0.0014])
  accents.push(new T.TubeGeometry(new T.CatmullRomCurve3(spring.map((p) => new V(...p))), 124, 0.009, 6))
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
    const pipe = (z: number): Point => [s * (0.168 + (0.97 - z) * 0.075), 0.589 + (z - 0.97) * 0.49, z]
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

// Rigid inserts attach directly to the deforming skeleton. They stay with
// the correct limb when a crash transfers the rig to the world-space doll.
export function leathers(rider: T.Object3D, tint: T.Color, number: string) {
  const joint = (name: string) => rider.getObjectByName(name)!
  const paint = lacquer(tint)
  const head = joint('head'),
    spine = joint('spine')
  const fabric = painted(512, 768, (g) => {
    g.fillStyle = '#0e1421'
    g.fillRect(0, 0, 512, 768)
    for (let j = 0; j < 768; j += 9)
      for (let i = 0; i < 512; i += 9) {
        g.fillStyle = '#ffffff34'
        g.fillRect(i + (j % 2) * 4, j, 3, 3)
        g.fillStyle = '#070912'
        g.fillRect(i + (j % 2) * 4, j - 1, 3, 3)
      }
    g.fillStyle = '#' + tint.getHexString()
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(512, 0)
    g.lineTo(512, 98)
    g.lineTo(0, 180)
    g.fill()
    g.save()
    g.translate(256, 335)
    g.rotate(-0.075)
    g.textAlign = 'center'
    g.font = 'italic 800 424px "Barlow Condensed", sans-serif'
    g.lineWidth = 15
    g.strokeStyle = '#03040a'
    g.strokeText(number, 0, 130, 440)
    g.fillStyle = '#fff6d9'
    g.fillText(number, 0, 130, 440)
    g.fillRect(-190, 160, 380, 8)
    g.font = 'italic 800 87px "Barlow Condensed", sans-serif'
    g.fillText('REDLINE', 0, 250, 360)
    g.restore()
    g.fillStyle = '#' + tint.getHexString()
    g.fillRect(55, 631, 402, 14)
    g.strokeStyle = '#d7c8a6'
    g.lineWidth = 4
    g.setLineDash([9, 6])
    g.strokeRect(13, 12, 486, 744)
  })
  // Curve the dorsal panel over a moulded back protector.
  const panel = new T.PlaneGeometry(0.246, 0.335, 32, 22)
  const verts = panel.getAttribute('position')
  for (let i = 0; i < verts.count; i++) {
    const x = verts.getX(i),
      v = verts.getY(i) / 0.335 + 0.5
    verts.setXYZ(
      i,
      x * (0.78 + 0.22 * v),
      0.067 + 0.335 * v,
      0.131 + 0.039 * sin(PI * v) - 0.041 * (x / 0.123) ** 2,
    )
  }
  panel.computeVertexNormals()
  batch(spine, carbon, shell(0, 0.256, 0.076, 0.132, 0.197, 0.085))
  batch(spine, new T.MeshStandardMaterial({ map: fabric, roughness: 0.48, metalness: 0.12 }), panel)
  batch(
    spine,
    foam,
    new T.TorusGeometry(0.102, 0.018, 10, 40).rotateX(PI / 2).translate(0, 0.438, -0.011),
  )
  batch(
    head,
    carbon,
    fairing(
      [0.081, 0.096, 0.202, 0.251],
      [0.119, 0.09, 0.204, 0.241],
      [0.161, 0.075, 0.213, 0.229],
      [0.164, 0.001, 0.22, 0.221],
    ),
  )
  batch(head, ivory, bead(0.004, [-0.072, 0.219, 0.16], [0, 0.219, 0.165], [0.072, 0.219, 0.16]))
  for (const k of [-1, 1]) {
    const side = k < 0 ? 'L' : 'R'
    const upper = joint('upper_arm_' + side),
      shin = joint('shin_' + side),
      wrist = joint('wrist_' + side)
    batch(head, steel, strut([k * 0.129, 0.164, -0.022], [k * 0.139, 0.164, -0.022], 0.023))
    batch(
      head,
      satin,
      strut([k * 0.139, 0.164, -0.022], [k * 0.14, 0.164, -0.022], 0.013),
      bead(0.007, [k * 0.04, 0.259, -0.087], [k * 0.058, 0.29, -0.021], [k * 0.056, 0.285, 0.042]),
      bead(0.007, [k * 0.075, 0.138, 0.114], [k * 0.06, 0.131, 0.125], [k * 0.029, 0.129, 0.14]),
    )
    batch(
      head,
      paint,
      bead(0.005, [k * 0.115, 0.108, 0.054], [k * 0.073, 0.089, 0.105], [k * 0.017, 0.082, 0.124]),
    )
    batch(upper, paint, shell(k * 0.026, 0.027, 0, 0.083, 0.092, 0.105))
    batch(upper, carbon, shell(k * 0.053, 0.034, 0, 0.063, 0.077, 0.092))
    batch(
      upper,
      ivory,
      bead(0.007, [k * 0.048, 0.08, -0.072], [k * 0.104, 0.072, -0.012], [k * 0.083, 0.08, 0.049]),
    )
    batch(wrist, carbon, shell(0, 0.247, 0, 0.062, 0.083, 0.058))
    batch(wrist, paint, strut([0, 0.184, 0], [0, 0.205, 0], 0.058, 0.061))
    batch(
      shin,
      satin,
      shell(k * 0.05, 0.018, 0.019, 0.061, 0.086, 0.079),
      strut([0, 0.246, 0], [0, 0.424, 0], 0.079, 0.064),
    )
    batch(
      shin,
      paint,
      shell(k * 0.087, 0.024, 0.024, 0.029, 0.062, 0.054),
      strut([0, 0.213, 0], [0, 0.249, 0], 0.084, 0.08),
    )
    batch(
      shin,
      ivory,
      strut([0, 0.249, 0], [0, 0.262, 0], 0.081, 0.08),
      strut([k * 0.06, 0.409, 0], [k * 0.072, 0.409, 0], 0.032),
    )
    batch(shin, carbon, shell(0, 0.43, -0.027, 0.074, 0.067, 0.065))
  }
}
