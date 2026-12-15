export const pilots = [
  { name: 'Rook', number: '07', tint: 0xf33518, shoulders: 0.206, height: 0 },
  { name: 'Apex', number: '19', tint: 0x009eb4, shoulders: 0.195, height: -0.016 },
  { name: 'Bruno', number: '42', tint: 0xffae26, shoulders: 0.235, height: 0.032 },
  { name: 'Vega', number: '86', tint: 0xe1e8ef, shoulders: 0.186, height: -0.031 },
]
export const machines = [
  {
    name: 'Viper',
    asset: 'ratchet',
    style: 'Street',
    power: 1,
    steering: 1,
    grip: [0.308, 1.256, -0.308],
  },
  {
    name: 'Phantom',
    asset: 'phantom',
    style: 'Sport',
    power: 0.98,
    steering: 1.16,
    grip: [0.4, 1.08, -0.5],
  },
  {
    name: 'Revenant',
    asset: 'revenant',
    style: 'Muscle',
    power: 1.12,
    steering: 0.9,
    grip: [0.41, 1.21, -0.5],
  },
]
export const climates = ['Golden Hour', 'Daylight', 'Overcast', 'Rain', 'Midnight', 'Dynamic']
export const entry = (i: number, selected: number) => (i === 0 ? selected : i === selected ? 0 : i)
