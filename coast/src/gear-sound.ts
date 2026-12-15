import type { GearCue } from './gear'
import type { Cue } from './race'

// Timing, pitch, decay and relative level for the short arcade motifs.
// Each clip is mixed once and then reused on the existing master bus.
type Tone = [start: number, frequency: number, decay: number, level: number]
const sounds: Record<GearCue, Tone[]> = {
  pickup: [
    [0, 659, 0.14, 0.18],
    [0.069, 988, 0.2, 0.17],
    [0.123, 1318, 0.23, 0.115],
  ],
  steal: [
    [0, 523, 0.11, 0.16],
    [0.056, 784, 0.13, 0.16],
    [0.117, 1046, 0.23, 0.18],
    [0.19, 1568, 0.31, 0.12],
  ],
  drop: [
    [0, 390, 0.16, 0.19],
    [0.078, 293, 0.18, 0.17],
    [0.148, 196, 0.27, 0.23],
  ],
  wood: [
    [0, 148, 0.148, 0.4],
    [0, 318, 0.102, 0.24],
    [0.02, 757, 0.079, 0.12],
    [0.035, 975, 0.047, 0.07],
  ],
  iron: [
    [0, 284, 0.131, 0.29],
    [0.005, 683, 0.2, 0.197],
    [0.009, 1363, 0.27, 0.131],
    [0.01, 2197, 0.36, 0.079],
    [0.025, 3035, 0.26, 0.045],
  ],
  chain: [
    [0, 908, 0.124, 0.16],
    [0.007, 2186, 0.102, 0.11],
    [0.047, 1110, 0.125, 0.18],
    [0.05, 2827, 0.128, 0.089],
    [0.103, 1317, 0.24, 0.148],
    [0.105, 3057, 0.188, 0.091],
  ],
}
export function isGearCue(key: Cue): key is GearCue {
  return Object.hasOwn(sounds, key)
}
export function gearSound(cue: GearCue) {
  const rate = 24000,
    tones = sounds[cue]
  const samples = new Float32Array(
    Math.ceil(rate * Math.max(...tones.map(([start, , duration]) => start + duration))),
  )
  for (const [start, hz, length, amplitude] of tones) {
    const first = Math.round(start * rate)
    for (let i = 0; i < rate * length && i + first < samples.length; i++) {
      const time = i / rate
      const envelope =
        Math.min(1, time * 450) * Math.exp((-5 * time) / length) * Math.min(1, (length - time) * 220)
      const detune = cue === 'wood' ? 1.6 * (1 - Math.exp(-time * 102)) : 0
      const phase = 2 * Math.PI * (hz * time + detune)
      samples[i + first] += amplitude * envelope * (Math.sin(phase) + 0.19 * Math.sin(phase * 2.04))
    }
  }
  return { rate, samples }
}
