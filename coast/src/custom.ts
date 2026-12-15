import * as T from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { painted, light, redLight } from './paint'
const { sin, cos, PI } = Math
const rubber = painted(256, 2048, (g) => {
  const shade = g.createLinearGradient(0, 0, 256, 0)
  for (const [p, color] of [
    [0, '#1a1c21'],
    [0.2, '#292929'],
    [0.45, '#484442'],
    [0.53, '#504b46'],
    [0.8, '#292928'],
    [1, '#191b20'],
  ] as const)
    shade.addColorStop(p, color)
  g.fillStyle = shade
  g.fillRect(0, 0, 256, 2048)
  let seed = 31
  const random = () => {
    seed = Math.imul(seed, 16807) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < 64000; i++) {
    g.fillStyle = random() > 0.47 ? '#14100d31' : '#dbd4bb17'
    g.fillRect(random() * 256, random() * 2048, 1 + random(), 1 + random() * 4)
  }
  for (const dir of [-1, 1]) {
    g.save()
    g.translate(128, 0)
    g.scale(dir, 1)
    for (let n = -1; n < 24; n++) {
      const y = (2048 * n) / 23 + (dir === 1 ? 22 : 0)
      for (const [offset, w, color] of [
        [3, 7, '#989589'],
        [0, 8, '#121314'],
        [-1, 4, '#080909'],
      ] as const) {
        g.beginPath()
        g.moveTo(8, y + offset)
        g.quadraticCurveTo(45, y + 26 + offset, 70, y + 36 + offset)
        g.lineTo(104, y + 75 + offset)
        g.lineWidth = w
        g.strokeStyle = color
        g.stroke()
        g.beginPath()
        g.moveTo(51, y + 4 + offset)
        g.lineTo(92, y + 26 + offset)
        g.lineWidth = w * 0.62
        g.stroke()
      }
    }
    g.restore()
  }
})
rubber.wrapT = T.RepeatWrapping
const tire = new T.MeshStandardMaterial({
  map: rubber,
  bumpMap: rubber,
  bumpScale: 0.0023,
  roughness: 0.73,
})
const black = new T.MeshStandardMaterial({ color: 0x121622, metalness: 0.48, roughness: 0.33 })
const alloy = new T.MeshStandardMaterial({ color: 0xc5b7a1, metalness: 0.88, roughness: 0.26 })
const hot = new T.MeshBasicMaterial({ color: 0xff3014, toneMapped: false })
function add(parent: T.Object3D, g: T.BufferGeometry, m: T.Material) {
  const mesh = new T.Mesh(g, m)
  mesh.castShadow = true
  mesh.receiveShadow = true
  parent.add(mesh)
  return mesh
}
function tread(wheel: T.Object3D, tint: T.Color, rear: boolean) {
  const geo = new T.BufferGeometry()
  const pos: number[] = [],
    uv: number[] = [],
    idx: number[] = []
  for (let j = 0; j <= 96; j++)
    for (let i = 0; i <= 20; i++) {
      const a = (2 * PI * j) / 96,
        f = i / 20,
        t = (f - 0.5) * PI
      const r = 0.264 + 0.077 * Math.pow(Math.max(0, cos(t)), 0.69)
      pos.push(sin(t) * 0.087, r * sin(a), r * cos(a))
      uv.push(f, j / 96)
      const k = j * 21 + i
      if (i && j) idx.push(k - 22, k - 21, k, k - 22, k, k - 1)
    }
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.computeVertexNormals()
  add(wheel, geo, tire)
  const circles: T.BufferGeometry[] = [],
    disc: T.BufferGeometry[] = []
  for (const side of [-1, 1]) {
    circles.push(new T.TorusGeometry(0.231, 0.005, 5, 52).rotateY(PI / 2).translate(0.065 * side, 0, 0))
    const hub = side * (rear ? 0.092 : 0.086)
    disc.push(new T.TorusGeometry(0.151, 0.012, 6, 48).rotateY(PI / 2).translate(hub, 0, 0))
    for (let i = 0; i < 8; i++) {
      const a = (2 * PI * i) / 8
      disc.push(new T.CylinderGeometry(0.009, 0.012, 0.132, 6).translate(hub, 0.083, 0).rotateX(a))
    }
  }
  add(
    wheel,
    mergeGeometries(circles),
    new T.MeshStandardMaterial({ color: tint, emissive: tint, emissiveIntensity: 0.2 }),
  )
  add(wheel, mergeGeometries(disc), alloy)
}
export function custom(body: T.Object3D, wheels: T.Object3D[], tint: T.Color, number: string) {
  wheels[1].scale.x *= 1.41
  wheels[0].scale.x *= 1.02
  wheels.forEach((wheel, i) => tread(wheel, tint, i === 1))
  // Split wraparound running lights with individual emitters and a smoke lens.
  const trim: T.BufferGeometry[] = [new T.BoxGeometry(0.178, 0.08, 0.25).translate(0, 0.956, 1.025)],
    leds: T.BufferGeometry[] = [],
    pipes: T.BufferGeometry[] = []
  for (const side of [-1, 1]) {
    const tilt = 0.135 * side
    trim.push(new T.BoxGeometry(0.145, 0.084, 0.099).rotateZ(tilt).translate(0.068 * side, 0.948, 1.124))
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 12; i++) {
        const t = i / 11
        leds.push(
          new T.BoxGeometry(0.009, 0.012, 0.012)
            .rotateZ(tilt)
            .translate(side * (0.013 + t * 0.113), 0.921 + 0.026 * j + 0.024 * t * t, 1.178),
        )
      }

    const tip = new T.TorusGeometry(0.046, 0.005, 8, 28)
      .rotateX(-0.39)
      .translate(0.175 * side, 0.58, 0.963)
    pipes.push(tip)
    for (const z of [0.88, 0.92])
      pipes.push(
        new T.TorusGeometry(0.053, 0.004, 6, 28)
          .rotateX(-0.39)
          .translate(0.175 * side, 0.548 + (z - 0.88) * 0.4, z),
      )
    trim.push(new T.BoxGeometry(0.014, 0.245, 0.031).rotateX(-0.25).translate(0.07 * side, 0.84, 1.149))
    trim.push(
      new T.CylinderGeometry(0.046, 0.057, 0.134, 24)
        .rotateX(PI / 2 - 0.39)
        .translate(0.175 * side, 0.554, 0.9),
    )
  }
  add(body, mergeGeometries(trim), black)
  add(body, mergeGeometries(pipes), alloy)
  const brake = new T.MeshBasicMaterial({ color: 0xff1906, toneMapped: false })
  add(body, mergeGeometries(leds), brake)
  add(body, new T.BoxGeometry(0.075, 0.008, 0.012).translate(0, 0.981, 1.175), hot)
  const plate = painted(256, 140, (g) => {
    g.fillStyle = '#10151d'
    g.fillRect(0, 0, 256, 140)
    g.strokeStyle = '#d5ccac'
    g.lineWidth = 6
    g.strokeRect(4, 4, 248, 132)
    g.fillStyle = '#ffc540'
    g.textAlign = 'center'
    g.font = '600 28px "Barlow Condensed"'
    g.fillText('C O S T A', 128, 36)
    g.fillStyle = '#f4efe1'
    g.font = 'italic 800 98px "Barlow Condensed"'
    g.fillText('RL • ' + number, 128, 119)
  })
  add(
    body,
    new T.PlaneGeometry(0.194, 0.106).rotateX(-0.27).translate(0, 0.768, 1.187),
    new T.MeshStandardMaterial({ map: plate, roughness: 0.43 }),
  )
  const glow = light(body, redLight, 0.63, 0.24, 1)
  glow.position.set(0, 0.947, 1.205)
  return (on: boolean, boost: boolean) => {
    brake.color.setHex(on ? 0xffb676 : 0xff2b06)
    glow.material.opacity = on ? 2.35 : boost ? 1.52 : 0.91
  }
}

/** Reflective trim and recessed lamp louvers for the passing sedans. */
export function trimCar(root: T.Object3D, id: number) {
  const steel: T.BufferGeometry[] = [],
    dark: T.BufferGeometry[] = []
  const amber = new T.MeshBasicMaterial({ color: 0xff9f29, toneMapped: false })
  const indicators: T.BufferGeometry[] = []
  const rect = (x: number, y: number, z: number, w: number, h: number, d: number) =>
    new T.BoxGeometry(w, h, d).translate(x, y, z)
  for (const side of [-1, 1]) {
    steel.push(rect(side * 0.94, 0.58, 0, 0.045, 0.045, 3.82))
    dark.push(rect(side * 0.94, 0.48, 0, 0.05, 0.082, 3.72))
    for (const z of [-0.68, 0.39]) steel.push(rect(side * 0.922, 1.01, z, 0.072, 0.043, 0.2))
    dark.push(rect(side * 0.61, 0.785, -2.086, 0.559, 0.29, 0.049))
    indicators.push(rect(side * 0.821, 0.705, -2.127, 0.079, 0.074, 0.015))
    for (let i = 0; i < 3; i++)
      dark.push(rect(side * 0.64, 0.769 + 0.059 * i, 2.067, 0.396, 0.012, 0.02))
    for (let i = 0; i < 8; i++)
      steel.push(rect(side * (0.416 + 0.052 * i), 0.773, -2.122, 0.009, 0.239, 0.012))
    dark.push(rect(side * 0.61, 0.849, -2.126, 0.011, 0.13, 0.018))
  }
  for (const z of [-2.054, 2.054]) {
    dark.push(rect(0, 0.465, z, 1.93, 0.118, 0.102))
    steel.push(rect(0, 0.536, z, 1.86, 0.035, 0.107))
  }
  dark.push(rect(0, 0.795, -2.126, 0.576, 0.25, 0.019))
  for (let i = 0; i < 4; i++) steel.push(rect(0, 0.702 + i * 0.062, -2.14, 0.573, 0.015, 0.014))
  steel.push(rect(0, 0.812, -2.15, 0.091, 0.084, 0.023))
  add(root, mergeGeometries(dark), black)
  add(root, mergeGeometries(steel), alloy)
  add(root, mergeGeometries(indicators), amber)
  const plate = painted(320, 88, (g) => {
    g.fillStyle = '#f7f1d9'
    g.fillRect(0, 0, 320, 88)
    g.fillStyle = '#083489'
    g.fillRect(0, 0, 32, 88)
    g.fillRect(288, 0, 32, 88)
    g.fillStyle = '#1a2233'
    g.textAlign = 'center'
    g.font = 'italic 800 78px "Barlow Condensed"'
    g.fillText(['CA 218 BD', 'SV 592 CL', 'SP 140 OV'][id], 160, 70, 236)
  })
  const plates = new T.MeshStandardMaterial({ map: plate })
  for (const side of [-1, 1]) {
    add(
      root,
      new T.PlaneGeometry(0.51, 0.14)
        .rotateY(side === 1 ? 0 : PI)
        .translate(0, side === 1 ? 0.79 : 0.615, side * 2.153),
      plates,
    )
  }
}
