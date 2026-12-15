const results = [
  { title: 'Victory', label: 'Gold Cup', cup: 'gold' },
  { title: '2nd Place', label: 'Silver Cup', cup: 'silver' },
  { title: '3rd Place', label: 'Finish', cup: null },
  { title: '4th Place', label: 'Finish', cup: null },
  { title: '5th Place', label: 'Finish', cup: null },
  { title: '6th Place', label: 'Finish', cup: null },
  { title: '7th Place', label: 'Finish', cup: null },
  { title: '8th Place', label: 'Finish', cup: null },
] as const

export type Cup = NonNullable<(typeof results)[number]['cup']>

export function resultFor(place: number) {
  const result = results[place - 1]
  if (!result) throw new RangeError('Invalid finishing position')
  return result
}
