export const LENGTH = 3600
export const villages = [
  [386, 550, 'SANTA LUCIA'],
  [862, 1038, 'PORTO BLU'],
  [1378, 1542, 'SAN MARCO'],
  [1774, 1906, 'BELVEDERE'],
  [2072, 2208, 'RIVIERA'],
  [2484, 2674, 'MARINA'],
  [3094, 3214, 'CASTELLO'],
  [3376, 3642, 'COSTA ROSSA'],
] as const
export const bridges = [
  [635, 788],
  [2776, 2980],
] as const
export const onBridge = (s: number) => bridges.some(([a, b]) => s >= a && s <= b)
export const streets = [[-18, 36], [67, 140], [171, 250], ...villages.map(([a, b]) => [a, b])]
export const inTown = (s: number) => streets.some(([start, end]) => s >= start && s < end)
export const junction = 119
export const shopOffset = (s: number) => 8.55 + 0.37 * Math.cos(s)
export const palmSites = [7, 20, 35, 69, 82, 104, 134, 174, 185, 203, 224]
export const shops: [number, number, number, number][] = [
  [2, 3, 11, 10],
  [13, 1, 10.8, 11.6],
  [22.4, 0, 8.5, 10.1],
  [30.2, 2, 8, 9.5],
  [73, 1, 10.2, 10],
  [83.4, 3, 10.6, 11.3],
  [93, 0, 10.4, 10.1],
  [101.5, 2, 10.8, 10.4],
  [110, 1, 10.4, 11.7],
  [128, 3, 10, 10.5],
  [137, 0, 9, 9.7],
  [179, 2, 11.5, 10.5],
  [189, 1, 9, 11.2],
  [199, 0, 11, 10],
  [210, 3, 11, 10.3],
  [222, 2, 11.8, 11.7],
  [233, 1, 10.4, 10.4],
  [244, 0, 10.7, 11.2],
]
export const planters: number[] = []
for (let s = 1; s < 245; s += 2.3) {
  if (inTown(s) && Math.abs(s - junction) > 5 && s % 7 < 2.8) planters.push(s)
}
export const coastPalms = [22, 64, 78, 128, 148, 181, 216]

export const pennants = [26, 71, 84, 97, 111, 130, 179, 191, 211]
for (const [n, [start, end]] of villages.entries()) {
  let s: number = start
  let lot = 0
  while (s < end - 7) {
    const width = Math.min(end - s, 9.3 + 2.25 * Math.sin(s * 3.14 + n) ** 2)
    const center = s + width / 2
    const height = 8.2 + 4.5 * Math.cos(center * 0.32 + n) ** 2
    shops.push([center, (n + lot * 3) % 4, width + 0.12, height])
    if (lot % 2 === 0) palmSites.push(s + 1.5)
    for (const dx of [3.1, 7.5]) planters.push(s + dx)
    if (lot % 4 === 0 || (start > 3300 && lot % 2 === 0)) pennants.push(Math.round(center))
    s += width
    lot++
  }
}
for (let s = 257; s < LENGTH + 45; s += 11 + Math.floor(8 * Math.cos(s * 0.67) ** 2)) {
  if (onBridge(s)) continue
  if (inTown(s) || Math.cos(s * 0.04) > -0.2) coastPalms.push(s)
  if (!inTown(s) && Math.sin(s * 0.05) > 0.22) palmSites.push(s)
}
