import type { Cue, Sprint } from './race'
export class Sound {
  engine?: AudioContext
  bus?: GainNode
  enabled = true
  private skid?: { gain: GainNode; band: BiquadFilterNode }
  clips = new Map<string, AudioBuffer>()
  loops = new Map<string, { src: AudioBufferSourceNode; volume: GainNode }>()
  unlock() {
    if (this.engine) {
      void this.engine.resume()
      return
    }
    const audio = (this.engine = new AudioContext())
    const master = (this.bus = audio.createGain())
    master.gain.value = this.enabled ? 0.67 : 0
    master.connect(audio.destination)
    const rubber = audio.createBuffer(1, audio.sampleRate, audio.sampleRate)
    const noise = rubber.getChannelData(0)
    for (let i = 0; i < noise.length; i++) noise[i] = 2 * Math.random() - 1
    const skid = audio.createBufferSource(),
      band = audio.createBiquadFilter(),
      gain = audio.createGain()
    skid.buffer = rubber
    skid.loop = true
    band.type = 'bandpass'
    band.Q.value = 7
    gain.gain.value = 0
    skid.connect(band).connect(gain).connect(master)
    skid.start()
    this.skid = { gain, band }
    for (const key of ['phantom_idle', 'phantom_high', 'wind', 'crash', 'hit_1', 'swing', 'shift']) {
      void fetch('./audio/' + key + '.mp3')
        .then((r) => r.arrayBuffer())
        .then((b) => audio.decodeAudioData(b))
        .then((clip) => {
          this.clips.set(key, clip)
          if (['phantom_idle', 'phantom_high', 'wind'].includes(key)) {
            const src = audio.createBufferSource(),
              volume = audio.createGain()
            volume.gain.value = 0
            src.buffer = clip
            src.loop = true
            src.connect(volume).connect(master)
            src.start()
            this.loops.set(key, { src, volume })
          }
        })
        .catch((err) => console.warn('音频载入失败', key, err))
    }
  }
  toggle() {
    this.enabled = !this.enabled
    if (this.bus) this.bus.gain.value = this.enabled ? 0.67 : 0
  }
  signal(key: Cue) {
    const a = this.engine
    if (!a || !this.bus) return
    if (['beep', 'go', 'finish'].includes(key)) {
      const notes = key === 'finish' ? [523, 659, 783, 1047] : [key === 'go' ? 985 : 493]
      notes.forEach((hz, i) => {
        const o = a.createOscillator(),
          vol = a.createGain(),
          start = a.currentTime + i * 0.1
        o.frequency.value = hz
        vol.gain.setValueAtTime(0.17, start)
        vol.gain.exponentialRampToValueAtTime(0.001, start + (key === 'beep' ? 0.16 : 0.44))
        o.connect(vol).connect(this.bus!)
        o.start(start)
        o.stop(start + 0.52)
      })
      return
    }
    if (key === 'impact' || key === 'kick' || key === 'parry') {
      const transient = a.createOscillator(),
        volume = a.createGain(),
        t = a.currentTime
      const kick = key === 'kick',
        duration = kick ? 0.154 : 0.092
      transient.frequency.setValueAtTime(key === 'parry' ? 680 : kick ? 146 : 236, t)
      transient.frequency.exponentialRampToValueAtTime(kick ? 42 : 72, t + duration)
      volume.gain.setValueAtTime(0.001, t)
      volume.gain.exponentialRampToValueAtTime(kick ? 0.56 : 0.38, t + 0.004)
      volume.gain.exponentialRampToValueAtTime(0.001, t + duration)
      transient.connect(volume).connect(this.bus)
      transient.start(t)
      transient.stop(t + duration)
    }
    const clip = this.clips.get(
      (
        {
          impact: 'hit_1',
          kick: 'hit_1',
          swish: 'swing',
          boost: 'shift',
          pass: 'wind',
          fall: 'crash',
          block: 'hit_1',
          parry: 'hit_1',
          wake: 'shift',
        } as Record<string, string>
      )[key] || key,
    )
    if (!clip) return
    const sample = a.createBufferSource()
    sample.buffer = clip
    sample.playbackRate.value =
      key === 'kick'
        ? 0.79
        : key === 'pass'
          ? 2.7
          : key === 'block'
            ? 0.68
            : key === 'parry'
              ? 1.53
              : key === 'fall'
                ? 0.74
                : 1
    sample.connect(this.bus)
    sample.start()
  }
  update(r: Sprint, gas: boolean) {
    const a = this.engine
    if (!a) return
    const active = (r.phase === 'count' || r.phase === 'run') && !r.you.fall
    const speed = Math.abs(r.you.v)
    if (this.skid) {
      const { band, gain } = this.skid
      const slip = Math.min(1, r.you.slide * 0.42 + Math.abs(r.you.slip) + (r.you.braking ? 0.22 : 0))
      band.frequency.setTargetAtTime(550 + speed * 28 + r.you.slide * 380, a.currentTime, 0.04)
      gain.gain.setTargetAtTime(active ? slip * Math.min(0.97, speed / 19) : 0, a.currentTime, 0.055)
    }
    const gear = Math.min(4, Math.floor(speed / 11))
    for (const [k, loop] of this.loops) {
      const rpm = (speed - gear * 7.7) / 19
      const rate =
        k === 'wind' ? 0.72 + speed / 71 : k === 'phantom_idle' ? 0.96 + rpm : 0.54 + rpm * 0.82
      const level =
        k === 'wind'
          ? speed / 135
          : k === 'phantom_idle'
            ? 0.36 / (1 + speed * 0.16)
            : (0.08 + Math.min(1, speed / 19) * 0.52) * (gas ? 1 : 0.36)
      loop.src.playbackRate.setTargetAtTime(rate, a.currentTime, 0.067)
      loop.volume.gain.setTargetAtTime(active ? level : 0, a.currentTime, 0.056)
    }
    while (r.events.length) this.signal(r.events.shift()!)
  }
}
