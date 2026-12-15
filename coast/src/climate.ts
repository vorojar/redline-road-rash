import { gallery, tunnel } from './layout.ts'
const ease = (t: number, a: number, b: number) => {
  const u = Math.max(0, Math.min(1, (t - a) / (b - a)))
  return u * u * (3 - 2 * u)
}
// Sampling the race clock rather than wall time keeps rewind deterministic.
export function climate(mode: number, t: number) {
  const dynamic = mode === 5
  const day = mode === 1 ? 1 : dynamic ? 1 - ease(t, 0, 20) : 0
  const cloud = mode === 2 || mode === 3 ? 1 : dynamic ? ease(t, 14, 28) * (1 - ease(t, 48, 61)) : 0
  const rain = mode === 3 ? 1 : dynamic ? ease(t, 24, 31) * (1 - ease(t, 41, 52)) : 0
  const wet = mode === 3 ? 1 : dynamic ? ease(t, 26, 39) * (1 - ease(t, 52, 75)) : 0
  const night = mode === 4 ? 1 : dynamic ? ease(t, 48, 71) : 0
  return { day, cloud, rain, wet, night }
}
export const shelter = (s: number) =>
  Math.max(
    ...[gallery, tunnel].map(([a, b]) => ease(s, a - 6, a + 6) * (1 - ease(s, b - 6, b + 6))),
  )
