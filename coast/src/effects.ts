import * as T from 'three/webgpu'
import { at, heading } from './road'
import { light, yellowLight } from './paint'
import type { Sprint } from './race'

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
  const glow = light(streaks, yellowLight, 1.25, 1.25, 1)
  return (race: Sprint) => {
    const b = race.burst,
      age = race.clock - b.at
    streaks.visible = age < 0.39 && race.phase !== 'finish'
    if (!streaks.visible) return
    streaks.position.copy(at(b.s, b.x, b.y))
    streaks.rotation.y = -heading(b.s)
    glow.material.opacity = Math.max(0, 2.6 - age * 24)
    streaks.material.opacity = 1 - age / 0.39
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
