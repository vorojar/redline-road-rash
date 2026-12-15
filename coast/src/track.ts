import { LENGTH } from './layout.ts'
// Angles are measured clockwise from the initial straight. The easing function
// leaves zero curvature at the joins so the rider can unwind the steering.
export const turns = [
  { start: 14, end: 68, angle: 0.68, name: 'Lighthouse Bend' },
  { start: 81, end: 126, angle: -0.94, name: 'Harbor Hairpin' },
  { start: 144, end: 191, angle: 0.48, name: 'Coastal Bend' },
]
// Alternating sweeping headlands, hairpins and fast approaches. Each pair
// returns to the prevailing bearing so the coastline never folds onto itself.
for (let i = 0, start = 256; start < LENGTH - 185; i++) {
  const span = [86, 99, 65, 90, 73][i % 5]
  const angle = [-0.81, 0.73, -0.67, 0.92, -0.76, 0.64][i % 6]
  const mid = start + span + 23 + (i % 4) * 9
  if (mid + span > LENGTH - 40) break
  turns.push(
    { start, end: start + span, angle, name: 'Cape Bend' },
    { start: mid, end: mid + span, angle: -angle, name: 'Return Bend' },
  )
  start = mid + span + 47 + (i % 3) * 20
}
export function heading(s: number) {
  let yaw = 0
  for (const c of turns) {
    if (s <= c.start) break
    yaw +=
      s >= c.end
        ? c.angle
        : c.angle * (1 - Math.cos((Math.PI * (s - c.start)) / (c.end - c.start))) * 0.5
  }
  return yaw
}
export function curvature(s: number) {
  for (const c of turns) {
    if (s < c.start) break
    if (s < c.end) {
      const k = Math.PI / (c.end - c.start)
      return c.angle * k * 0.5 * Math.sin((s - c.start) * k)
    }
  }
  return 0
}
// Keep the marina descent, then roll over successive headlands. The grade
// is the derivative of the altitude used by both the road and the physics.
export const seaLevel = -18
const rolling = (s: number) => Math.max(0, s - 240) * 0.013
export const elevation = (s: number) =>
  -0.014 * Math.min(s, 240) -
  (0.014 / 0.013) * Math.sin(rolling(s)) +
  3.8 * (1 - Math.cos(rolling(s))) -
  (0.047 / 0.036) * Math.sin(s * 0.036)
export const grade = (s: number) =>
  -0.014 * Math.cos(rolling(s)) + 0.0494 * Math.sin(rolling(s)) - 0.047 * Math.cos(0.036 * s)
export const bendLimit = (c: (typeof turns)[number]) =>
  Math.sqrt((15 * 2 * (c.end - c.start)) / (Math.PI * Math.abs(c.angle)))
