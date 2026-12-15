import { LENGTH } from './layout.ts'
import { Vector3 } from 'three/webgpu'

import { heading, curvature } from './track.ts'
export { heading, grade } from './track.ts'
export const elevation = (s: number) => -0.014 * s - (0.047 / 0.036) * Math.sin(s * 0.036)
const samples = [new Vector3()]
for (let i = 1; i <= LENGTH + 140; i++) {
  const a = heading(i - 0.5)
  samples.push(samples[i - 1].clone().add(new Vector3(Math.sin(a), 0, -Math.cos(a))))
}
/** Stations are metres along the centreline. Positive offsets are on the inland side. */
export function at(s: number, x = 0, h = 0) {
  const a = heading(s)
  const i = Math.max(0, Math.min(samples.length - 2, Math.floor(s)))
  const p = samples[i].clone().lerp(samples[i + 1], s - i)
  return p.set(p.x + x * Math.cos(a), elevation(s) + h, p.z + x * Math.sin(a))
}

// Invert the road frame only for lap scoring, terrain height and navigation.
// Side streets have no centreline attraction and can be explored in either direction.
export function locate(point: { x: number; z: number }, near: number) {
  let s = near
  for (let i = 0; i < 7; i++) {
    const a = heading(s),
      c = at(s)
    const forward = (point.x - c.x) * Math.sin(a) - (point.z - c.z) * Math.cos(a)
    if (Math.abs(forward) < 0.00001) break
    const offset = (point.x - c.x) * Math.cos(a) + (point.z - c.z) * Math.sin(a)
    s += forward / Math.max(0.25, 1 - offset * curvature(s))
  }
  const a = heading(s),
    c = at(s)
  return { s, x: (point.x - c.x) * Math.cos(a) + (point.z - c.z) * Math.sin(a) }
}
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
