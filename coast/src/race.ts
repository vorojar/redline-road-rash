export const LENGTH = 200
export type Phase = 'grid' | 'count' | 'run' | 'pause' | 'finish'
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
export const damp = (a: number, b: number, k: number, h: number) => a + (b - a) * (1 - Math.exp(-k * h))
export const control = () => ({ gas: false, brake: false, steer: 0, boost: false, attack: false })
export type Controls = ReturnType<typeof control>
export type Cue = 'beep' | 'go' | 'swish' | 'impact' | 'crash' | 'finish' | 'pass' | 'boost'
const bike = (s: number, x: number) => ({
  s,
  x,
  v: 0,
  tilt: 0,
  hit: 0,
  shove: 0,
  swing: 0,
  side: 1,
  cool: 0,
  home: x,
  finish: Infinity,
})
export type Bike = ReturnType<typeof bike>
export class Sprint {
  phase: Phase = 'grid'
  previous: Phase = 'grid'
  time = 0
  count = 0
  clock = 0
  roll = 0
  coast = 0
  you = bike(0, 0.65)
  pack = [bike(1, -0.68), bike(4, 2.75), bike(7.5, -2.78)]
  cars = [
    { s: 91, x: 1.53, v: 8 },
    { s: 155, x: -3.4, v: -13 },
    { s: 180, x: -3.1, v: -6 },
  ]
  fuel = 1
  boosting = false
  shake = 0
  flash = 0
  stun = 0
  hits = 0
  impacts = 0
  burst = { at: -10, s: 0, x: 0, y: 0, side: 0 }
  note = ''
  noteLife = 0
  lastAttack = false
  events: Cue[] = []
  get place() {
    const p = this.you
    return (
      1 + this.pack.filter((b) => (Number.isFinite(p.finish) ? b.finish < p.finish : b.s > p.s)).length
    )
  }
  get nearest() {
    let target: Bike | undefined
    let score = Infinity
    for (const b of this.pack) {
      const dx = Math.abs(b.x - this.you.x),
        ds = Math.abs(b.s - this.you.s)
      const d = dx + ds
      if (dx < 1.95 && ds < 1.85 && b.hit <= 0 && d < score) {
        target = b
        score = d
      }
    }
    return target
  }
  start() {
    Object.assign(this, new Sprint())
    this.phase = 'count'
    this.count = 2.25
    this.events.push('beep')
  }
  pause() {
    if (this.phase === 'run' || this.phase === 'count') {
      this.previous = this.phase
      this.phase = 'pause'
    }
  }
  resume() {
    if (this.phase === 'pause') this.phase = this.previous
  }
  notify(s: string) {
    this.note = s
    this.noteLife = 0.82
  }
  sparks(s: number, x: number, y: number, side: number) {
    this.burst = { at: this.clock, s, x, y, side }
  }
  impact(reason: string) {
    if (this.stun > 0) return
    this.stun = 0.68
    this.you.v *= 0.31
    this.flash = 0.5
    this.shake = 0.8
    this.impacts++
    this.notify(reason)
    this.events.push('crash')
  }
  tick(dt: number, c: Controls) {
    if (this.phase === 'pause') return
    this.clock += dt
    if (this.phase === 'grid') return
    if (this.phase === 'count') {
      const before = Math.ceil(this.count / 0.75)
      this.count = Math.max(0, this.count - dt)
      if (this.count < 1e-8) {
        this.count = 0
        this.phase = 'run'
        this.events.push('go')
      } else if (Math.ceil(this.count / 0.75) < before) this.events.push('beep')
      return
    }
    const p = this.you
    this.shake = Math.max(0, this.shake - dt * 2.7)
    this.flash = Math.max(0, this.flash - dt * 2.1)
    this.stun = Math.max(0, this.stun - dt)
    this.noteLife = Math.max(0, this.noteLife - dt)
    if (this.phase === 'finish') {
      this.roll += dt
      p.v = damp(p.v, 0, 2.8, dt)
      this.coast += p.v * dt
      p.tilt *= Math.exp(-6 * dt)
      p.swing = 0
      p.hit = 0
      for (const car of this.cars) car.s = clamp(car.s + car.v * dt, -20, 300)
      return
    }
    // The first throttle input releases the grid for everyone.
    if (this.time === 0 && !c.gas) return
    const old = p.s
    const active = c.boost && this.fuel > 0 && c.gas && !c.brake && this.stun <= 0
    if (active && !this.boosting) this.events.push('boost')
    this.boosting = active
    if (active) this.fuel = Math.max(0, this.fuel - dt / 1.75)
    const acc = c.brake
      ? -24
      : c.gas
        ? 10.5 * (1 - Math.pow(p.v / 42, 2)) + (active ? 13 : 0)
        : -3.2 - p.v * 0.085
    p.v = clamp(p.v + acc * dt, 0, 54)
    const travelSpeed = p.v
    p.s += travelSpeed * dt
    const steer = c.steer * Math.min(p.v / 5, 1)
    const curve = Math.sin(p.s * 0.047 - 0.35) * 0.32
    p.tilt = damp(p.tilt, -steer * 0.57 - curve * Math.min(p.v / 28, 1), 9, dt)
    p.x += (steer * (4.4 + 0.048 * p.v) + p.shove - curve * p.v * 0.087) * dt
    if (Math.abs(p.x) > 4.95) {
      if (this.stun <= 0) this.sparks(p.s, p.x, 0.52, -Math.sign(p.x))
      this.impact('擦碰护栏')
      p.x = Math.sign(p.x) * 4.85
      p.shove = -Math.sign(p.x) * 5
    }
    if (c.attack && !this.lastAttack && p.cool <= 0) {
      p.side = (this.nearest?.x ?? p.x + (steer || -1)) > p.x ? 1 : -1
      p.swing = 0.48
      p.cool = 0.6
      this.events.push('swish')
    }
    this.lastAttack = c.attack
    for (const [i, b] of this.pack.entries()) {
      if (b.s >= 290) continue
      const prev = b.s
      const end = [35, 39, 38][i]
      b.v = clamp(b.v + dt * ([10, 10.4, 9.6][i] * (1 - (b.v / end) ** 2)), 0, end)
      b.s += b.v * dt
      if (prev < LENGTH && b.s >= LENGTH) b.finish = this.time + (LENGTH - prev) / b.v
      let lane = b.home + Math.sin(this.time * 1.7 + i) * 0.48
      if (i === 0 && Math.abs(b.s - p.s) < 4 && b.hit <= 0) lane = p.x - 1.28
      for (const car of this.cars) {
        if (
          car.s - b.s > -3 &&
          car.s - b.s < Math.max(18, (b.v - car.v) * 1.25) &&
          Math.abs(lane - car.x) < 1.85
        )
          lane = car.x + (b.home > car.x ? 2.35 : -Math.sign(car.x) * 2.35)
      }
      b.x = clamp(b.x + dt * (clamp((lane - b.x) * 2.6, -4, 4) + b.shove), -4.8, 4.8)
      const side = Math.sign(b.x - p.x) || 1
      b.tilt = damp(b.tilt, clamp((-curve * b.v) / 30 - (lane - b.x) * 0.22, -0.68, 0.68), 7, dt)
      const ds = b.s - p.s,
        dx = Math.abs(b.x - p.x)
      if (ds < 1.6 && ds > -1.6 && dx < 0.9) {
        b.x = clamp(p.x + side * 0.9, -4.9, 4.9)
        p.x = b.x - side * 0.9
        if (ds > 1.1) p.v = Math.min(p.v, b.v)
      }
      if (
        p.swing > 0.31 &&
        p.swing - dt <= 0.31 &&
        side === p.side &&
        dx < 2 &&
        Math.abs(ds) < 2 &&
        b.hit <= 0
      ) {
        b.shove = side * 6
        b.hit = 0.65
        b.v *= 0.56
        b.swing = 0
        this.sparks(p.s, (b.x + p.x) / 2, 1.31, side)
        this.hits++
        this.shake = 0.52
        this.events.push('impact')
        this.notify('命中  ·  ' + this.hits)
      }
      if (this.time > 1.65 && dx < 1.6 && Math.abs(ds) < 1.5 && b.cool <= 0 && b.hit <= 0) {
        b.swing = 0.64
        b.cool = 3
        b.side = -side
      }
      if (b.swing > 0.31 && b.swing - dt <= 0.31 && dx < 1.9 && Math.abs(ds) < 1.8 && this.stun === 0) {
        this.sparks(p.s, (b.x + p.x) / 2, 1.25, -side)
        p.shove = -side * 4
        p.hit = 0.38
        p.v *= 0.84
        this.shake = 0.45
        this.flash = 0.32
        this.events.push('impact')
        this.notify('受到撞击')
      }
    }
    for (const b of [p, ...this.pack]) {
      b.shove *= Math.exp(-4 * dt)
      b.swing = Math.max(0, b.swing - dt)
      b.cool = Math.max(0, b.cool - dt)
      b.hit = Math.max(0, b.hit - dt)
    }
    for (const car of this.cars) {
      if (car.s <= -20 || car.s >= 300) continue
      const gap = car.s - old
      car.s += car.v * dt
      if (Math.abs(gap) < 2.9 && Math.abs(p.x - car.x) < 1.45) {
        const away = p.x > car.x ? 1 : -1
        if (this.stun <= 0) this.sparks(p.s + 0.55, p.x, 0.71, away)
        this.impact('碰撞减速')
        p.x = clamp(car.x + away * 1.55, -4.88, 4.88)
        p.shove = away * 2
      } else if (gap > 0 && car.s <= p.s && Math.abs(p.x - car.x) < 2.4 && this.stun <= 0) {
        this.events.push('pass')
        this.notify('擦身而过')
      }
    }
    if (p.s >= LENGTH) {
      p.finish = this.time + (LENGTH - old) / travelSpeed
      this.time = p.finish
      p.s = LENGTH
      this.phase = 'finish'
      this.boosting = false
      this.events.push('finish')
    } else this.time += dt
  }
}
