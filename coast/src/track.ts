// Angles are measured clockwise from the initial straight. The easing function
// leaves zero curvature at the joins so the rider can unwind the steering.
export const turns = [
  { start: 14, end: 68, angle: 0.68, name: '灯塔弯' },
  { start: 81, end: 126, angle: -0.94, name: '港湾急弯' },
  { start: 144, end: 191, angle: 0.48, name: '海滨弯' },
]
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
export const grade = (s: number) => -0.014 - 0.047 * Math.cos(s * 0.036)
export const bendLimit = (c: (typeof turns)[number]) =>
  Math.sqrt((15 * 2 * (c.end - c.start)) / (Math.PI * Math.abs(c.angle)))
