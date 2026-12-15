import { Vector3 } from 'three/webgpu'

export const heading = (s: number) => 0.34 * (0.94 - Math.cos(s * 0.047 - 0.35))
export const grade = (s: number) => -0.014 - 0.047 * Math.cos(s * 0.036)
export const elevation = (s: number) => -0.014 * s - (0.047 / 0.036) * Math.sin(s * 0.036)
const samples = [new Vector3()]
for (let i = 1; i <= 400; i++) {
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
