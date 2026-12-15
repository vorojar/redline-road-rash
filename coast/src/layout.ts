export const LENGTH = 3600
export const streets = [
  [-18, 36],
  [67, 140],
  [171, 250],
]
export const inTown = (s: number) => streets.some(([start, end]) => s >= start && s < end)
export const junction = 119
export const shopOffset = (s: number) => 8.55 + 0.37 * Math.cos(s)
export const palmSites = [7, 20, 35, 69, 82, 104, 134, 174, 185, 203, 224]
export const shops = [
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
] as const
export const planters: number[] = []
for (let s = 1; s < 245; s += 2.3) {
  if (inTown(s) && Math.abs(s - junction) > 5 && s % 7 < 2.8) planters.push(s)
}
export const coastPalms = [22, 64, 78, 128, 148, 181, 216]
