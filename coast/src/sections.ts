// Build an extra section ahead of the visible road. A seek, crash or reverse
// can move the camera directly into any section, without passing its neighbours.
export const span = 200
export function nearby(station: number, end: number) {
  const first = Math.max(0, Math.floor((station - 330) / span))
  const last = Math.min(Math.ceil(end / span) - 1, Math.floor((station + 460) / span))
  const ranges = []
  for (let i = first; i <= last; i++)
    ranges.push([i * span, Math.min(end, (i + 1) * span)] as const)
  return ranges
}
