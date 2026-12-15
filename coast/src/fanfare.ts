import type { Cup } from './results'

const rate = 24000
const tau = Math.PI * 2
// Two short original stings. Mix offline at a fixed rate so that even on
// mobile the entire ceremony needs only one interruptible Web Audio source.
export function fanfare(cup: Cup) {
  const gold = cup === 'gold'
  const duration = gold ? 3.3 : 2.1
  const samples = new Float32Array(rate * duration)
  function note(start: number, hz: number, length: number, level: number, bell = false) {
    const offset = Math.round(start * rate)
    for (let i = 0; i < Math.min(length * rate, samples.length - offset); i++) {
      const time = i / rate,
        phase = tau * hz * time
      const env =
        Math.min(1, time / (bell ? 0.005 : 0.023)) *
        Math.exp((-(bell ? 5 : 3.3) * time) / length) *
        Math.min(1, (length - time) * 18)
      const wave = bell
        ? Math.sin(phase) + 0.26 * Math.sin(2.006 * phase) + 0.105 * Math.sin(4.14 * phase)
        : Math.sin(phase) +
          0.4 * Math.sin(phase * 2) +
          0.25 * Math.sin(phase * 3.003) +
          0.13 * Math.sin(phase * 4)
      samples[offset + i] += env * level * wave
    }
  }
  const cadence = gold ? 0.145 : 0.165
  const tune = gold ? [392, 523.25, 659.25, 784, 1046.5] : [440, 554.37, 659.25, 880]
  const arrival = cadence * (tune.length - 1)
  tune.forEach((hz, i) => {
    const start = i * cadence
    note(start, hz / 2, 0.54, 0.16)
    note(start + 0.014, hz, 0.78, 0.1, true)
  })
  const chord = gold ? [130.81, 196, 329.63, 392, 523.25] : [110, 164.81, 277.18, 329.63, 440]
  chord.forEach((hz, i) => note(arrival + i * 0.013, hz, gold ? 2.3 : 1.25, 0.105))
  if (gold)
    [1046.5, 1318.51, 1568, 2093, 1568, 2637].forEach((hz, i) =>
      note(0.89 + i * 0.116, hz, 1.52, 0.063, true),
    )
  // A low thump and a short spray of filtered noise on the confetti burst.
  let previous = 0
  for (let i = 0; i < rate * 0.84; i++) {
    const t = i / rate,
      noise = 2 * Math.random() - 1
    samples[i] +=
      (gold ? 0.34 : 0.19) *
      Math.sin(tau * (53 * t + 2.7 * (1 - Math.exp(-42 * t)))) *
      Math.exp(-15 * t)
    samples[i] += (noise - previous) * 0.088 * Math.exp(-7 * t) * Math.min(1, t * 260)
    previous = noise
  }
  return { rate, samples }
}
