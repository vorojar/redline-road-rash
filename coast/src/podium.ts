import * as T from 'three/webgpu'
import { painted, light, softSpot } from './paint'
import type { Cup } from './results'

const { PI, sin, cos, exp } = Math
const tau = 2 * PI

// Studio strip lights indexed by view-space normals. Highlights travel over
// the relief and the handles as the cup turns, without a second environment map.
function finish(gold: boolean) {
  const matcap = painted(512, 512, (g) => {
    const bands = g.createLinearGradient(0, 0, 512, 0)
    const strips: [number, string, string][] = [
      [0, '#ffef99', '#e6fcff'],
      [0.03, '#712c06', '#282f48'],
      [0.09, '#e28207', '#7f96b2'],
      [0.14, '#ffda4d', '#c5def3'],
      [0.225, '#fff7c8', '#ffffff'],
      [0.23, '#ffdb68', '#bfd8ef'],
      [0.32, '#ffb114', '#8694b4'],
      [0.42, '#bc6004', '#4a5e7b'],
      [0.46, '#7d3204', '#27334a'],
      [0.47, '#c87508', '#516787'],
      [0.61, '#ffca32', '#c8dbea'],
      [0.67, '#ffe984', '#f2faff'],
      [0.69, '#fffde6', '#ffffff'],
      [0.73, '#fff7a3', '#eaf7ff'],
      [0.76, '#ffb928', '#91a6c4'],
      [0.86, '#923800', '#2b344f'],
      [0.91, '#562203', '#141d38'],
      [0.96, '#ffba24', '#a0c7e9'],
      [1, '#fffdb9', '#fff'],
    ]
    for (const [stop, warm, cold] of strips) bands.addColorStop(stop, gold ? warm : cold)
    g.fillStyle = bands
    g.fillRect(0, 0, 512, 512)
    const horizon = g.createLinearGradient(0, 0, 0, 512)
    for (const [stop, color] of [
      [0, '#fff6'],
      [0.16, '#fff0'],
      [0.32, '#fff7'],
      [0.34, '#ffffff00'],
      [0.51, '#20050000'],
      [0.61, '#170812b0'],
      [0.65, '#ffffff33'],
      [0.75, '#05081399'],
      [0.93, '#0002'],
      [1, '#fffb'],
    ] as const)
      horizon.addColorStop(stop, color)
    g.fillStyle = horizon
    g.fillRect(0, 0, 512, 512)
    const rim = g.createRadialGradient(256, 256, 217, 256, 256, 254)
    rim.addColorStop(0, '#fff0')
    rim.addColorStop(0.78, '#fff1')
    rim.addColorStop(1, '#fffd')
    g.fillStyle = rim
    g.fillRect(0, 0, 512, 512)
  })
  return new T.MeshMatcapMaterial({ matcap, toneMapped: false })
}

function trophy(gold: boolean, low: boolean) {
  const root = new T.Group(),
    metal = finish(gold)
  const enamel = new T.MeshPhongMaterial({ color: 0x11192b, specular: 0x7293be, shininess: 42 })
  const dark = metal.clone()
  dark.color.set(gold ? '#a05a22' : '#637a95')
  function add(shape: T.BufferGeometry, material: T.Material = metal, parent = root) {
    const m = new T.Mesh(shape, material)
    parent.add(m)
    return m
  }
  function lathe(profile: number[][], material: T.Material = metal) {
    return add(
      new T.LatheGeometry(
        profile.map(([r, y]) => new T.Vector2(r, y)),
        low ? 64 : 112,
      ),
      material,
    )
  }
  function ring(r: number, y: number, thickness: number, material: T.Material = metal) {
    const m = add(new T.TorusGeometry(r, thickness, 10, low ? 64 : 112), material)
    m.rotation.x = PI / 2
    m.position.y = y
  }
  // Foot, stepped black plinth, spindle and hollow rolled bowl.
  lathe(
    [
      [0, -1.8],
      [0.78, -1.8],
      [0.82, -1.77],
      [0.82, -1.7],
      [0.77, -1.67],
      [0.73, -1.64],
      [0.69, -1.26],
      [0.64, -1.22],
      [0, -1.22],
    ],
    enamel,
  )
  ring(0.814, -1.715, 0.021)
  ring(0.73, -1.63, 0.015)
  ring(0.678, -1.26, 0.028)
  lathe([
    [0, -1.23],
    [0.61, -1.23],
    [0.61, -1.18],
    [0.57, -1.15],
    [0.47, -1.12],
    [0.36, -1.08],
    [0.26, -0.99],
    [0.19, -0.84],
    [0.16, -0.7],
    [0.16, -0.52],
    [0.21, -0.43],
    [0.29, -0.38],
    [0.3, -0.28],
    [0, -0.28],
  ])
  ring(0.51, -1.135, 0.018, dark)
  ring(0.226, -0.44, 0.032)
  ring(0.164, -0.65, 0.025)
  ring(0.17, -0.71, 0.021, dark)
  ring(0.181, -0.78, 0.019)
  lathe([
    [0, -0.36],
    [0.27, -0.36],
    [0.39, -0.29],
    [0.54, -0.18],
    [0.66, -0.055],
    [0.76, 0.1],
    [0.84, 0.28],
    [0.905, 0.5],
    [0.951, 0.74],
    [0.986, 1.04],
    [1.013, 1.34],
    [1.036, 1.49],
    [1.082, 1.595],
    [1.074, 1.63],
    [1.03, 1.63],
    [0.966, 1.46],
    [0.91, 0.91],
    [0.83, 0.45],
    [0.68, 0.13],
    [0.46, -0.1],
    [0, -0.25],
  ])
  ring(1.061, 1.625, 0.059)
  ring(1.022, 1.435, 0.018, dark)
  ring(1.011, 1.361, 0.025)
  ring(0.787, 0.155, 0.021)
  ring(0.838, 0.278, 0.013, dark)
  ring(0.34, -0.306, 0.031)
  const bead = new T.SphereGeometry(1, 14, 10)
  for (const side of [-1, 1]) {
    const path = new T.CatmullRomCurve3(
      [
        [0.986, 1.22],
        [1.21, 1.4],
        [1.46, 1.43],
        [1.61, 1.24],
        [1.59, 0.94],
        [1.42, 0.63],
        [1.12, 0.38],
        [0.814, 0.25],
      ].map(([x, y]) => new T.Vector3(side * x, y, 0)),
    )
    add(new T.TubeGeometry(path, 48, 0.079, 12))
    const curl = new T.CatmullRomCurve3(
      [
        [1.47, 1.43],
        [1.32, 1.34],
        [1.28, 1.205],
        [1.37, 1.12],
        [1.45, 1.17],
      ].map(([x, y]) => new T.Vector3(side * x, y, 0)),
    )
    add(new T.TubeGeometry(curl, 24, 0.042, 10))
    const tip = add(bead)
    tip.scale.setScalar(0.068)
    tip.position.copy(curl.getPoint(1))
    for (const [x, y] of [
      [0.991, 1.22],
      [0.828, 0.256],
    ]) {
      const joint = add(bead)
      joint.scale.set(0.13, 0.158, 0.145)
      joint.position.set(side * x, y, 0)
    }
  }
  const engraving = painted(768, 164, (g) => {
    g.fillStyle = gold ? '#ffdf7d' : '#e4f6ff'
    g.font = 'italic 800 114px "Barlow Condensed"'
    g.textAlign = 'center'
    g.fillText('R E D L I N E', 384, 123, 434)
    for (const x of [61, 641])
      for (let i = 0; i < 3; i++) {
        g.save()
        g.translate(x + i * 29, 49)
        g.transform(1, 0, -0.26, 1, 0, 0)
        g.fillRect(0, 0, 15, 68)
        g.restore()
      }
  })
  const plaque = new T.MeshBasicMaterial({ map: engraving, transparent: true, toneMapped: false })
  const number = new T.Shape()
  const digits = gold
    ? [
        [-0.14, 0.12],
        [0.018, 0.235],
        [0.115, 0.235],
        [0.04, -0.23],
        [-0.098, -0.23],
        [-0.047, 0.072],
        [-0.14, 0.013],
      ]
    : [
        [-0.16, 0.12],
        [-0.06, 0.235],
        [0.098, 0.235],
        [0.18, 0.15],
        [0.161, 0.04],
        [-0.026, -0.122],
        [0.125, -0.122],
        [0.105, -0.23],
        [-0.201, -0.23],
        [-0.181, -0.127],
        [0.045, 0.077],
        [0.05, 0.124],
        [-0.026, 0.124],
        [-0.075, 0.06],
      ]
  number.moveTo(digits[0][0], digits[0][1])
  for (const [x, y] of digits.slice(1)) number.lineTo(x, y)
  number.closePath()
  const relief = new T.ExtrudeGeometry(number, {
    depth: 0.02,
    bevelSize: 0.009,
    bevelThickness: 0.009,
    bevelSegments: 3,
  })
  const leaves = new T.InstancedMesh(bead, metal, 40)
  const leaf = new T.Object3D()
  let index = 0
  for (const side of [0, PI]) {
    const seal = new T.Group()
    root.add(seal)
    seal.rotation.y = side
    const badge = new T.Group()
    badge.position.set(0, 0.827, 0.978)
    badge.rotation.x = 0.135
    seal.add(badge)
    const disk = add(new T.CylinderGeometry(0.38, 0.38, 0.087, 64), enamel, badge)
    disk.rotation.x = PI / 2
    add(new T.TorusGeometry(0.383, 0.036, 10, 64), metal, badge).position.z = 0.027
    add(new T.TorusGeometry(0.325, 0.009, 8, 64), metal, badge).position.z = 0.046
    add(relief, metal, badge).position.z = 0.055
    const brand = add(
      new T.CylinderGeometry(0.717, 0.743, 0.248, 40, 1, true, -0.818, 1.636),
      plaque,
      seal,
    )
    brand.position.y = -1.46
    for (const sign of [-1, 1])
      for (let i = 0; i < 10; i++) {
        const a = 0.24 + i * 0.184
        const x = 0.55 * sin(a) * sign,
          y = 0.882 - 0.512 * cos(a)
        const r = 0.982 + 0.176 * (y - 0.84) - 0.19 * (y - 0.84) ** 2
        const z = Math.sqrt(r * r - x * x)
        leaf.position.set(x, y, z)
        leaf.rotation.set(0.15, Math.atan2(x, z), sign * (a - PI / 2 + (i % 2 ? 0.48 : -0.48)), 'YXZ')
        leaf.scale.set(0.033, 0.106, 0.026)
        leaf.updateMatrix()
        leaves.setMatrixAt(index++, new T.Matrix4().makeRotationY(side).multiply(leaf.matrix))
      }
  }
  root.add(leaves)
  return root
}

function backdrop(gold: boolean) {
  return painted(1920, 1080, (g) => {
    g.fillStyle = '#070d17'
    g.fillRect(0, 0, 1920, 1080)
    const pool = g.createRadialGradient(1370, 490, 60, 1370, 490, 880)
    pool.addColorStop(0, gold ? '#b96e1e' : '#588dbc')
    pool.addColorStop(0.46, gold ? '#563421' : '#1b3f68')
    pool.addColorStop(0.88, '#101928')
    pool.addColorStop(1, '#0b111e')
    g.fillStyle = pool
    g.fillRect(0, 0, 1920, 1080)
    g.save()
    g.transform(1, -0.16, -0.42, 1, 360, 54)
    for (let y = -2; y < 17; y++)
      for (let x = -7; x < 34; x++) {
        if ((x + y) % 2 === 0) continue
        g.fillStyle = 'rgba(255,255,255,' + Math.max(0, (x - 6) / 26) * 0.067 + ')'
        g.fillRect(x * 76, y * 76, 76, 76)
      }
    for (const x of [650, 704, 1560, 1630, 1700]) {
      g.fillStyle = '#fff1'
      g.fillRect(x, 0, 3, 1300)
      g.fillStyle = '#ffffff06'
      g.fillRect(x + 3, 0, 44, 1300)
    }
    g.restore()
    const floor = g.createLinearGradient(0, 720, 0, 1080)
    floor.addColorStop(0, '#05071100')
    floor.addColorStop(1, '#060911')
    g.fillStyle = floor
    g.fillRect(0, 720, 1920, 360)
  })
}

function celebration(scene: T.Scene, gold: boolean, low: boolean) {
  const count = (low ? 115 : 220) * (gold ? 2 : 1)
  const flakes = new T.InstancedMesh(
    new T.PlaneGeometry(),
    new T.MeshBasicMaterial({ side: T.DoubleSide, toneMapped: false }),
    count,
  )
  flakes.frustumCulled = false
  scene.add(flakes)
  const colors = gold
    ? ['#ffb928', '#fff4bf', '#ff7448', '#ffdb56', '#fffffa', '#58d8f6']
    : ['#f7ffff', '#bde7ff', '#80bcff', '#bcaaff']
  const random = Math.random
  const pieces = Array.from({ length: count }, (_, i) => {
    const color = new T.Color(colors[i % colors.length])
    const side = i % 2 ? 1 : -1
    const burst = i < count * 0.45
    return {
      side,
      color,
      burst,
      delay: burst ? 0.25 * random() : 0.38 + random() * 2.8,
      x: burst ? 0.71 + side * 0.26 : random(),
      y: burst ? -0.5 : 0.54 + random() * 0.27,
      z: i % 6 === 0 ? 2.2 : -2.1,
      dx: burst ? -side * (0.02 + random() * 0.32) : random() * 0.16 - 0.08,
      dy: burst ? 1.68 + random() * 0.79 : -0.16 - random() * 0.18,
      spin: 4 + random() * 10,
      size: 0.042 + random() * 0.06,
    }
  })
  const obj = new T.Object3D(),
    tint = new T.Color()
  return (time: number, width: number, height: number) => {
    if (time > 6.8) {
      flakes.visible = false
      return
    }
    flakes.visible = true
    let n = 0
    for (const p of pieces) {
      const age = time - p.delay
      if (age <= 0) continue
      const y = p.y + age * (p.dy - (p.burst ? 1.26 : 0.039) * age)
      if (y < -0.55 || y > 0.57) continue
      const a = age * p.spin
      const x = p.x + p.dx * age + sin(a * 0.58) * 0.019
      if (x < 0.33 || x > 1.05) continue
      obj.position.set(width * (x - 0.5), height * y, p.z)
      obj.scale.set(p.size * 0.45, p.size, 1)
      obj.rotation.set(a * 0.67, a, a * 0.36)
      obj.updateMatrix()
      flakes.setMatrixAt(n, obj.matrix)
      flakes.setColorAt(
        n++,
        tint
          .copy(p.color)
          .multiplyScalar((0.55 + 0.45 * cos(a) ** 2) * T.MathUtils.smoothstep(x, 0.29, 0.57)),
      )
    }
    flakes.count = n
    flakes.instanceMatrix.needsUpdate = true
    if (flakes.instanceColor) flakes.instanceColor.needsUpdate = true
  }
}

export function podium(cup: Cup, low: boolean, reduced: boolean) {
  const gold = cup === 'gold'
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 30)
  camera.position.z = 10
  scene.background = backdrop(gold)
  const pivot = new T.Group()
  pivot.rotation.x = 0.154
  scene.add(pivot)
  const award = trophy(gold, low)
  pivot.add(award)
  scene.add(new T.HemisphereLight(0xe5edff, 0x6c6d9e, 1.68))
  const sun = new T.DirectionalLight(0xffffff, 2.15)
  sun.position.set(-3, 5, 4)
  scene.add(sun)
  const glow = light(scene, softSpot(gold ? '#ffad39' : '#80dfff'), 4.2, 0.75, 0.78)
  const shadow = new T.Sprite(
    new T.SpriteMaterial({ map: softSpot('#000000'), transparent: true, depthWrite: false }),
  )
  shadow.scale.set(3.15, 0.5, 1)
  scene.add(shadow)
  const sparkle = painted(128, 128, (g) => {
    g.fillStyle = 'white'
    g.translate(64, 64)
    for (let i = 0; i < 4; i++) {
      g.rotate(PI / 2)
      g.beginPath()
      g.moveTo(-6, 0)
      g.lineTo(0, -63)
      g.lineTo(6, 0)
      g.fill()
    }
  })
  const stars = [
    [-0.81, 1.63],
    [1.51, 1.42],
    [0.44, -1.12],
    [-1.56, 0.8],
  ].map(([x, y]) => {
    const star = light(award, sparkle, 1, 1, 1)
    star.position.set(x, y, Math.abs(x) < 1 ? 0.74 : 0.1)
    return star
  })
  const confetti = reduced ? null : celebration(scene, gold, low)
  return (renderer: T.WebGPURenderer, aspect: number, t: number) => {
    const height = Math.max(4.58, 6.72 / aspect),
      width = height * aspect
    camera.left = -width / 2
    camera.right = width / 2
    camera.top = height / 2
    camera.bottom = -height / 2
    camera.updateProjectionMatrix()
    const x = 0.211 * width
    const reveal = reduced ? 1 : 1 - exp(-6 * t) * cos(t * 7)
    pivot.position.set(x, (reveal - 1) * 0.72 + (reduced ? 0 : 0.05 * sin(t * 2)), 0)
    pivot.scale.setScalar(0.64 + 0.36 * reveal)
    glow.position.set(x, -1.828, -1.21)
    shadow.position.set(x, -1.82, -1.14)
    const phase = t * 0.95
    award.rotation.y = reduced ? -0.14 : phase - 0.34 * sin(2 * phase) - 1.42 * exp(-4 * t)
    stars.forEach((star, i) => {
      const pulse = reduced ? 0 : Math.max(0, cos(t * 3.8 - 1.38 - i * 1.53)) ** 14
      star.scale.setScalar(0.58 * pulse)
      star.material.rotation = t * 0.8
    })
    confetti?.(t, width, height)
    renderer.render(scene, camera)
  }
}
