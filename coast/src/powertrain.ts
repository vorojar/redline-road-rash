import { curvature } from './track.ts'

// Road speeds in metres per second at the upper change point for each ratio.
export const ratios = [15.5, 25, 35, 45, 54, 69]
export const topSpeed = 59
export const boostSpeed = 69
// Off-throttle drag, in metres per second squared.
export const coastDrag = (speed: number) => 2.3 + speed * 0.088
export function gearFor(speed: number, previous: number) {
  let gear = previous
  while (gear < ratios.length - 1 && speed > ratios[gear]) gear++
  while (gear > 0 && speed < ratios[gear - 1] * 0.85) gear--
  return gear
}
export function revs(speed: number, gear: number) {
  return Math.max(0.108, Math.min(1, speed / ratios[gear]))
}

// Preview the next apex using the same braking envelope for the pack and
// the player. The tighter marina junction has its own lower speed limit.
export function pace(s: number, speed: number, boost = false) {
  const open = Math.min(1, Math.max(0, (s - 191) / 66))
  const vMax = 31 + open * (topSpeed - 31) + (boost ? 7 + open * 3 : 0)
  if (open === 0)
    return (
      Math.min(31, Math.sqrt(10.3 / Math.max(0.0001, Math.abs(curvature(s + speed * 0.4))))) +
      (boost ? 7 : 0)
    )
  const grip = 10.3 + open * (boost ? 29 : 19)
  let squared = vMax * vMax
  for (let d = 0; d <= 95; d += 5) {
    const k = Math.abs(curvature(s + d))
    if (k > 0.0001) squared = Math.min(squared, grip / k + 2 * 17 * Math.max(0, d - speed * 0.16))
  }
  return Math.sqrt(squared)
}
