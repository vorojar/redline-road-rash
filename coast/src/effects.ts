import type { RaceView } from './tape'
import { gearInfo } from './gear'
import * as T from 'three/webgpu'
import { at, heading } from './road'
import { light, yellowLight } from './paint'

/** World-space impact streaks stay at the collision, so the camera rides through them. */
export function impacts(scene: T.Scene) {
  const count = 34
  const geometry = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(count * 6), 3)
  geometry.setAttribute('position', pos)
  const streaks = new T.LineSegments(
    geometry,
    new T.LineBasicMaterial({
      color: 0xffc162,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      blending: T.AdditiveBlending,
    }),
  )
  streaks.frustumCulled = false
  scene.add(streaks)
  const halo = new T.Mesh(
    new T.RingGeometry(0.75, 1, 6),
    new T.MeshBasicMaterial({
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      side: T.DoubleSide,
    }),
  )
  const echo = new T.Mesh(new T.RingGeometry(0.9, 1, 32), halo.material)
  streaks.add(halo, echo)
  const glow = light(streaks, yellowLight, 0.47, 0.47, 1)
  return (race: RaceView) => {
    const b = race.burst,
      age = race.clock - b.at
    streaks.visible = age < 0.216 && race.phase !== 'finish'
    if (!streaks.visible) return
    streaks.position.copy(at(b.s, b.x, b.y))
    streaks.rotation.y = -heading(b.s)
    const hue = b.effect ? gearInfo[b.effect].color : '#ffc162'
    streaks.material.color.set(hue)
    glow.material.color.set(b.effect ? hue : '#ffffff')
    halo.visible = b.effect === 'iron'
    echo.visible = !!b.effect
    const radius = 0.08 + age * 3.86
    halo.material.color.set(hue)
    halo.scale.setScalar(radius * 0.83)
    halo.rotation.z = age * 4
    echo.scale.set(radius, b.effect === 'wood' ? radius * 0.56 : radius, 1)
    echo.rotation.z = b.side * 0.65
    halo.material.opacity = Math.max(0, 0.93 - age * 4.8)
    glow.material.opacity = Math.max(0, 1.35 - age * 16)
    streaks.material.opacity = 1 - age / 0.216
    for (let i = 0; i < count; i++) {
      const speed = 2 + 4 * Math.sin(i * 3.8) ** 2
      const dx = b.side * speed * (0.43 + Math.cos(i * 2.4)),
        dy = speed * Math.sin(i * 2.4) + 1.1,
        dz = 2 * Math.sin(i * 1.73) - 1
      for (let j = 0; j < 2; j++) {
        const t = Math.max(0, age - j * 0.033)
        pos.setXYZ(2 * i + j, dx * t, Math.max(0.04 - b.y, dy * t - 7.3 * t * t), dz * t)
      }
    }
    pos.needsUpdate = true
  }
}

/** A few banking seabirds give the headland a scale reference. */
export function flock(scene: T.Scene) {
  const material = new T.MeshBasicMaterial({ color: 0x423734, side: T.DoubleSide })
  const wing = new T.BufferGeometry()
  wing.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [0, 0, 0, 0.38, 0.12, -0.085, 0.91, 0.07, 0.18, 0.41, 0.12, 0.115, 0, 0, 0.21],
      3,
    ),
  )
  wing.setIndex([0, 1, 3, 1, 2, 3, 0, 3, 4])
  const birds = Array.from({ length: 9 }, () => {
    const body = new T.Group()
    for (const sign of [-1, 1]) {
      const mesh = new T.Mesh(wing, material)
      mesh.scale.x = sign
      body.add(mesh)
    }
    scene.add(body)
    return body
  })
  return (t: number) =>
    birds.forEach((bird, i) => {
      const group = Math.floor(i / 3),
        k = i % 3,
        w = t * 0.225 + group * 3
      const lane = -21 + Math.sin(w) * 11 - 3 * k
      const s = 64 + group * 65 + 13 * Math.cos(w) - k * 4
      bird.position.copy(at(s, lane, 5 + 0.9 * k + Math.sin(w * 2 + i)))
      bird.rotation.set(0.08, Math.PI / 2 - w - heading(s), 0.25 * Math.cos(w))
      const flap = 0.12 + Math.sin(t * 7 + i) * Math.max(0, Math.cos(w * 2.3)) * 0.32
      bird.children[0].rotation.z = -flap
      bird.children[1].rotation.z = flap
    })
}

/** A fixed pool of world-space wheel spray and hot metal trails. */
export function trails(scene: T.Scene, low: boolean) {
  const cap = low ? 112 : 256
  const points = new T.BufferGeometry()
  const colors = new T.BufferAttribute(new Float32Array(cap * 6), 3)
  const pos = new T.BufferAttribute(new Float32Array(cap * 6), 3)
  points.setAttribute('position', pos)
  points.setAttribute('color', colors)
  const mat = new T.LineBasicMaterial({
    transparent: true,
    vertexColors: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  })
  const lines = new T.LineSegments(points, mat)
  lines.frustumCulled = false
  scene.add(lines)
  const pool = Array.from({ length: cap }, () => ({
    born: -1,
    life: 0,
    o: new T.Vector3(),
    v: new T.Vector3(),
    hot: false,
    alpha: 1,
  }))
  let last = 0,
    next = 0
  function emit(
    s: number,
    x: number,
    y: number,
    direction: number,
    hot: boolean,
    t: number,
    alpha: number,
  ) {
    const b = pool[next]
    next = (next + 1) % cap
    b.born = t
    b.life = hot ? 0.17 + Math.random() * 0.26 : 0.14 + Math.random() * 0.14
    b.hot = hot
    b.alpha = alpha
    b.o.copy(at(s, x, y))
    b.v.set(
      (Math.random() - 0.5) * (hot ? 6 : 1.6),
      Math.random() * (hot ? 3 : 1.45) + 0.41,
      (hot ? 4 : 1) + Math.random() * 4,
    )
    b.v.applyAxisAngle(up, -direction)
  }
  const up = new T.Vector3(0, 1, 0)
  return (r: RaceView) => {
    const t = r.clock
    lines.visible = r.phase === 'run' || r.phase === 'pause'
    if (!lines.visible || t < last) {
      for (const b of pool) b.life = 0
      pos.array.fill(0)
      pos.needsUpdate = true
      last = t
      return
    }
    if (t === last) return
    const dt = Math.min(0.06, t - last)
    last = t
    for (const b of [r.you, ...r.pack]) {
      if (b.s > r.you.s + 42 || b.s < r.you.s - 8) continue
      const f = b.fall
      if (f && f.age > 0.24 && f.speed > 2 && f.bikeHeight < 0.12) {
        const side = -Math.sin(f.rock) * 0.72
        const s = f.s - side * Math.sin(f.turn)
        for (let n = 0; n < dt * (low ? 130 : 250); n++)
          emit(s, f.x + side * Math.cos(f.turn), 0.086, heading(s), true, t, 0.99)
      } else if (!f && b.v > 9) {
        const s = b.s - 0.85
        const x = b.x - Math.sin(b.yaw) * 0.85 - Math.sin(b.tilt) * 0.08
        const force = (1 + 2.1 * b.slide + (b.braking ? 0.6 : 0)) * Math.min(1, b.v / 34)
        const count = dt * force * (low ? 66 : 137)
        for (let n = Math.random(); n < count; n++)
          emit(s, x, 0.068, heading(s) + b.yaw, false, t, 0.31 * force)
      }
    }
    for (let i = 0; i < cap; i++) {
      const b = pool[i],
        age = t - b.born
      if (age < 0 || age >= b.life) {
        if (b.life > 0) {
          b.life = 0
          colors.setXYZ(2 * i, 0, 0, 0)
          colors.setXYZ(2 * i + 1, 0, 0, 0)
        }
        continue
      }
      const intensity = b.alpha * (1 - age / b.life)
      for (let j = 0; j < 2; j++) {
        const h = Math.max(0, age - (j ? 0 : b.hot ? 0.032 : 0.017))
        const brightness = intensity * (j ? 1 : 0.24)
        pos.setXYZ(
          2 * i + j,
          b.o.x + b.v.x * h,
          b.o.y + Math.max(-0.034, b.v.y * h - 4.91 * h * h),
          b.o.z + b.v.z * h,
        )
        colors.setXYZ(
          2 * i + j,
          brightness,
          brightness * (b.hot ? 0.46 : 0.91),
          brightness * (b.hot ? 0.08 : 0.78),
        )
      }
    }
    colors.needsUpdate = pos.needsUpdate = true
  }
}

// A fixed ring buffer leaves rubber on the road at the rear contact patch.
// Resetting, rejoining and pausing never draw a line across the circuit.
export function skidMarks(scene: T.Scene) {
  const capacity = 440
  const geo = new T.BufferGeometry()
  const positions = new T.BufferAttribute(new Float32Array(capacity * 18), 3)
  geo.setAttribute('position', positions)
  geo.setDrawRange(0, 0)
  const marks = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      color: 0x110f13,
      transparent: true,
      opacity: 0.64,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  marks.frustumCulled = false
  scene.add(marks)
  let index = 0,
    last = -1
  let prior: T.Vector3[] = []
  return (r: RaceView) => {
    if (r.clock === last) return
    if (r.clock < last || r.phase === 'grid' || r.phase === 'count') {
      prior = []
      index = 0
      geo.setDrawRange(0, 0)
    }
    last = r.clock
    const b = r.you
    if (
      r.phase !== 'run' ||
      b.fall ||
      b.invulnerable > 1 ||
      b.v < 7 ||
      (!b.braking && b.slide < 0.21)
    ) {
      prior = []
      return
    }
    const s = b.s - 0.79 * Math.cos(b.yaw)
    const x = b.x - 0.79 * Math.sin(b.yaw) - 0.085 * Math.sin(b.tilt)
    const next = [at(s, x - 0.077, 0.016), at(s, x + 0.077, 0.016)]
    if (prior.length) {
      const distance = prior[0].distanceTo(next[0])
      if (distance < 0.13) return
      if (distance < 4) {
        let i = (index++ % capacity) * 6
        for (const v of [prior[0], prior[1], next[0], next[0], prior[1], next[1]])
          positions.setXYZ(i++, v.x, v.y, v.z)
        positions.needsUpdate = true
        geo.setDrawRange(0, Math.min(capacity, index) * 6)
      }
    }
    prior = next
  }
}
