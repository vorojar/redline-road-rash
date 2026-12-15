import { kinds, type Kind } from './gear.ts'
import { gearSound, isGearCue } from './gear-sound.ts'
import { resultFor, type Cup } from './results.ts'
import { fanfare } from './fanfare.ts'
import { revs } from './powertrain.ts'
import type { Cue, Sprint } from './race'
export class Sound {
  engine?: AudioContext
  bus?: GainNode
  enabled = true
  private gear = 0
  private shiftingUntil = 0
  private loaded = false
  private nextPop = 0
  private running = false
  private others: { src: AudioBufferSourceNode; gain: GainNode; pan: StereoPannerNode }[] = []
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
    const limiter = audio.createDynamicsCompressor()
    limiter.threshold.value = -13
    limiter.ratio.value = 5
    limiter.knee.value = 10
    limiter.attack.value = 0.004
    limiter.release.value = 0.135
    master.connect(limiter).connect(audio.destination)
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
    for (const key of [
      'phantom_start',
      'phantom_low',
      'phantom_coast',
      'phantom_pop',
      'phantom_idle',
      'phantom_high',
      'wind',
      'crash',
      'hit_1',
      'swing',
      ...kinds.flatMap((kind) => ['move-' + kind, 'hit-' + kind]),
      'chain-tick',
      'shift',
    ]) {
      void fetch('./audio/' + key + '.mp3')
        .then((r) => r.arrayBuffer())
        .then((b) => audio.decodeAudioData(b))
        .then((clip) => {
          this.clips.set(key, clip)
          if (key === 'phantom_start' && this.running) this.oneShot(key, 0.48, 1)
          if (key === 'phantom_low') {
            for (let i = 0; i < 7; i++) {
              const src = audio.createBufferSource(),
                gain = audio.createGain(),
                pan = audio.createStereoPanner()
              gain.gain.value = 0
              src.loop = true
              src.buffer = clip
              src.connect(pan).connect(gain).connect(master)
              src.start(0, i * 0.61)
              this.others.push({ src, gain, pan })
            }
          }
          if (
            ['phantom_idle', 'phantom_low', 'phantom_coast', 'phantom_high', 'wind'].includes(key)
          ) {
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
        .catch((err) => console.warn('Audio failed to load', key, err))
    }
  }
  toggle() {
    this.enabled = !this.enabled
    if (this.bus) this.bus.gain.value = this.enabled ? 0.67 : 0
  }
  private oneShot(key: string, level: number, rate: number) {
    const clip = this.clips.get(key),
      a = this.engine
    if (!clip || !a || !this.bus) return
    const source = a.createBufferSource(),
      gain = a.createGain()
    source.buffer = clip
    source.playbackRate.value = rate
    gain.gain.value = level
    source.connect(gain).connect(this.bus)
    source.start()
  }
  private music?: AudioBufferSourceNode
  private celebrate(cup: Cup) {
    const a = this.engine!
    const { rate, samples } = fanfare(cup)
    const buffer = a.createBuffer(1, samples.length, rate)
    buffer.getChannelData(0).set(samples)
    const src = a.createBufferSource()
    src.buffer = buffer
    src.connect(this.bus!)
    this.music = src
    src.onended = () => {
      if (this.music === src) this.music = undefined
    }
    src.start()
  }
  private lastRattle = 0
  private signal(key: Cue) {
    const a = this.engine
    if (!a || !this.bus) return
    if (key === 'chain-tick') {
      this.lastRattle = (this.lastRattle + 1) % 3
      this.oneShot(key, 0.22, 0.91 + this.lastRattle * 0.09)
      return
    }
    if (key.startsWith('move-') || key.startsWith('hit-')) {
      const hit = key.startsWith('hit-')
      const kind = key.split('-')[1] as Kind
      if (this.clips.has(key)) this.oneShot(key, hit ? 1.25 : 0.84, 1)
      else this.signal(kind) // First action while the short recording is decoding.
      return
    }
    if (isGearCue(key)) {
      if (!this.clips.has(key)) {
        const { rate, samples } = gearSound(key)
        const clip = a.createBuffer(1, samples.length, rate)
        clip.getChannelData(0).set(samples)
        this.clips.set(key, clip)
      }
      this.oneShot(key, key === 'iron' ? 0.53 : 1, 1)
      return
    }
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
      const slip = Math.min(
        1,
        r.you.slide * 0.42 + Math.abs(r.you.slip) + (r.you.braking ? 0.22 : 0),
      )
      band.frequency.setTargetAtTime(550 + speed * 28 + r.you.slide * 380, a.currentTime, 0.04)
      gain.gain.setTargetAtTime(
        active ? slip * Math.min(0.97, speed / 19) : 0,
        a.currentTime,
        0.055,
      )
    }
    const gear = r.you.posture.gear,
      rpm = revs(speed, gear),
      now = a.currentTime
    const loaded = active && gas && r.phase === 'run'
    if (r.phase === 'count' && !this.running) this.oneShot('phantom_start', 0.48, 1)
    this.running = r.phase === 'count' || r.phase === 'run' || r.phase === 'pause'
    if (active && gear !== this.gear && speed > 9) {
      this.shiftingUntil = now + 0.098
      this.oneShot('shift', 0.39, gear > this.gear ? 1.04 : 0.81)
      if (gear < this.gear) this.oneShot('phantom_pop', 0.24, 1.16)
    }
    if (!loaded && active && this.loaded && speed > 22 && now > this.nextPop) {
      this.oneShot('phantom_pop', 0.33, 0.87 + rpm * 0.22)
      this.nextPop = now + 0.64
    }
    this.gear = gear
    this.loaded = loaded
    const cut = now < this.shiftingUntil ? 0.33 : 1
    const throttle = loaded ? (r.boosting ? 1.12 : 1) : 0.2
    const high = Math.max(0, Math.min(1, (rpm - 0.42) / 0.32))
    const moving = Math.min(1, speed / 6)
    const crowd = Math.min(1, (r.clock - r.impactAt) * 5 + 0.42)
    this.others.forEach(({ src, gain, pan }, i) => {
      const b = r.pack[i]
      if (!b || b.fall || !active) {
        gain.gain.setTargetAtTime(0, now, 0.035)
        return
      }
      const dz = b.s - r.you.s,
        dx = b.x - r.you.x
      const approach = (r.you.v - b.v) * Math.sign(dz)
      const pitch = 0.83 + (i % 4) * 0.06 + revs(Math.abs(b.v), b.posture.gear) * 0.62
      src.playbackRate.setTargetAtTime(
        pitch * (1 + Math.max(-0.17, Math.min(0.17, approach / 225))),
        now,
        0.06,
      )
      gain.gain.setTargetAtTime((0.145 * crowd) / (1 + 0.06 * dz * dz + 0.09 * dx * dx), now, 0.055)
      pan.pan.setTargetAtTime(Math.tanh(dx * 0.67), now, 0.055)
    })
    for (const [k, loop] of this.loops) {
      let rate = 1,
        level = 0
      switch (k) {
        case 'phantom_idle':
          rate = 0.96 + 0.53 * moving
          level = 0.4 * (1 - 0.94 * moving)
          break
        case 'phantom_low':
          rate = 0.58 + 1.34 * rpm
          level = (1 - 0.72 * high) * 0.55 * moving * throttle * cut
          break
        case 'phantom_high':
          rate = 0.51 + rpm * 0.93
          level = 0.6 * high * throttle * cut
          break
        case 'phantom_coast':
          rate = 0.55 + rpm * 0.92
          level = (loaded ? 0.045 : 0.38) * moving
          break
        case 'wind':
          rate = 0.66 + speed / 78
          level = 0.32 * (speed / 65) ** 1.55
          break
      }
      loop.src.playbackRate.setTargetAtTime(rate, now, 0.05)
      loop.volume.gain.setTargetAtTime(active ? level * crowd : 0, now, cut < 1 ? 0.013 : 0.048)
    }
    if (this.music && r.phase !== 'finish') {
      this.music.stop()
      this.music = undefined
    }
    while (r.events.length) {
      const cue = r.events.shift()!
      const cup = cue === 'finish' ? resultFor(r.place).cup : null
      if (cup) this.celebrate(cup)
      else this.signal(cue)
    }
  }
}
