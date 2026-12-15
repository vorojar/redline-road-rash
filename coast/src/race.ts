import { curvature, grade, heading, turns, bendLimit } from './track.ts'
import { Tumble, RECOVERY, STEP } from './tumble.ts'
export const LENGTH = 200
export type Phase = 'grid' | 'count' | 'run' | 'pause' | 'finish'
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
export const damp = (a: number, b: number, k: number, h: number) => a + (b - a) * (1 - Math.exp(-k * h))
export const control = () => ({
  gas: false,
  brake: false,
  steer: 0,
  boost: false,
  attack: false,
  guard: false,
})
export type Controls = ReturnType<typeof control>
export type Cue =
  | 'beep'
  | 'go'
  | 'swish'
  | 'impact'
  | 'crash'
  | 'finish'
  | 'pass'
  | 'boost'
  | 'block'
  | 'parry'
  | 'fall'
  | 'wake'
export { STEP }
const bike = (s: number, x: number) => ({
  s,
  x,
  v: 0,
  yaw: 0,
  steer: 0,
  tilt: 0,
  pitch: 0,
  braking: false,
  home: x,
  finish: Infinity,
  hit: 0,
  shove: 0,
  swing: 0,
  side: 1,
  cool: 0,
  guard: 0,
  guardSide: -1,
  stamina: 1,
  balance: 100,
  guardLock: 0,
  counter: 0,
  hurtSide: 1,
  stun: 0,
  invulnerable: 0,
  fall: null as Tumble | null,
})
export type Bike = ReturnType<typeof bike>
const approach = (x: number, dt: number) => Math.max(0, x - dt)
const between = (a: Bike, b: Bike, s = 1.65, x = 1.72) =>
  Math.abs(a.s - b.s) < s && Math.abs(a.x - b.x) < x
const inPlay = (b: Bike) => !b.fall && b.finish === Infinity && b.invulnerable <= 0
const attackTime = 0.5
const contact = 0.276
const windup = 0.46

export class Sprint {
  phase: Phase = 'grid'
  previous: Phase = 'grid'
  time = 0
  count = 0
  clock = 0
  roll = 0
  coast = 0
  you = bike(0, 0.65)
  pack = [bike(0.78, -0.64), bike(3.6, 2.88), bike(6.2, -2.92)]
  cars = [
    { s: 73, x: 3.56, v: 7.1 },
    { s: 151, x: -3.83, v: -11 },
    { s: 233, x: -3.45, v: -7.5 },
  ]
  fuel = 1
  boosting = false
  shake = 0
  flash = 0
  hits = 0
  impacts = 0
  falls = 0
  blocks = 0
  knockouts = 0
  burst = { at: -10, s: 0, x: 0, y: 0, side: 0 }
  note = ''
  noteLife = 0
  private swingTarget: Bike | undefined = undefined
  lastAttack = false
  events: Cue[] = []
  lastBoost = -1
  brakeWarning = false
  get place() {
    const p = this.you
    return (
      1 + this.pack.filter((b) => (Number.isFinite(p.finish) ? b.finish < p.finish : b.s > p.s)).length
    )
  }
  get nearest() {
    const p = this.you
    let target: Bike | undefined,
      score = Infinity
    if (!inPlay(p)) return
    for (const b of this.pack) {
      const d = Math.abs(b.x - p.x) + Math.abs(b.s - p.s)
      if (inPlay(b) && between(p, b) && d < score) {
        target = b
        score = d
      }
    }
    return target
  }
  get threat() {
    if (!inPlay(this.you)) return
    return this.pack.find((b) => b.swing > contact && between(b, this.you, 2.5, 2.35))
  }
  get bend() {
    const p = this.you
    const turn = turns.find((c) => p.s < c.end - 5)
    if (!turn) return
    const limit = bendLimit(turn),
      distance = Math.max(0, turn.start - p.s)
    const toPeak = (turn.start + turn.end) / 2 - p.s
    const brakeDistance = (p.v * p.v - limit * limit) / (2 * 16) + p.v * 0.66
    return {
      turn,
      limit,
      distance,
      slow:
        p.v > (this.brakeWarning ? limit - 0.7 : limit + 1.5) &&
        toPeak > -4 &&
        (toPeak < brakeDistance || this.brakeWarning),
    }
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
  notify(note: string, life = 0.78) {
    this.note = note
    this.noteLife = life
  }
  sparks(s: number, x: number, y: number, side: number) {
    this.burst = { at: this.clock, s, x, y, side }
  }
  crash(b: Bike, side: number) {
    if (!inPlay(b)) return
    b.fall = new Tumble(b.s, b.x, b.v, side, b.tilt, b.yaw)
    b.swing = b.guard = b.shove = b.counter = b.v = 0
    b.braking = false
    if (b === this.you) {
      this.falls++
      this.boosting = false
      this.flash = 0.61
      this.shake = 1
      this.events.push('fall')
      this.noteLife = 0
    }
  }
  impact(b: Bike, reason: string, side: number, hard: boolean) {
    if (!inPlay(b) || b.stun > 0) return
    b.stun = 0.52
    if (b === this.you) {
      this.sparks(b.s, b.x, 0.54, side)
      this.impacts++
      this.shake = 0.75
      this.flash = 0.36
      this.boosting = false
      if (!hard) {
        this.notify(reason)
        this.events.push('crash')
      }
    }
    if (hard) {
      this.crash(b, side)
      return
    }
    b.v *= 0.64
    b.shove = side * 3.5
    b.yaw = side * 0.16
    b.steer = side * 0.18
    b.hit = 0.35
    b.hurtSide = side
  }
  private recover(b: Bike) {
    const f = b.fall!
    f.advance()
    if (f.age < RECOVERY) return
    const station = Math.min(LENGTH - 3, f.origin + Math.min(6, (f.s - f.origin) * 0.43))
    const riders = [this.you, ...this.pack].filter((o) => o !== b && !o.fall)
    const lanes = [0, 1.82, -1.82, 3.4, -3.4]
    const clear = lanes.find(
      (x) =>
        this.cars.every((c) => Math.abs(station - c.s) > 6 || Math.abs(x - c.x) > 1.65) &&
        riders.every((o) => Math.abs(station - o.s) > 3 || Math.abs(x - o.x) > 1),
    )
    const home = b.home
    Object.assign(b, bike(station, clear ?? 0), { home, v: 7.5, invulnerable: 1.1 })
    if (b === this.you) {
      this.brakeWarning = false
      this.events.push('wake')
      this.notify('重新上路', 0.68)
    }
  }
  private drive(dt: number, c: Controls) {
    const p = this.you
    const active = c.boost && this.fuel > 0 && c.gas && !c.brake && p.guard <= 0 && p.stun <= 0
    if (active && !this.boosting && this.clock - this.lastBoost > 0.35) {
      this.lastBoost = this.clock
      this.events.push('boost')
    }
    this.boosting = active
    if (active) this.fuel = approach(this.fuel, dt / 1.75)
    p.braking = c.brake
    const drive = c.brake
      ? -19
      : c.gas
        ? 10 * (1 - (p.v / 45) ** 2) + (active ? 12 : 0)
        : -3.8 - p.v * 0.09
    const acc = drive - 9.81 * grade(p.s) - (p.guard ? 2 : 0) - Math.abs(p.steer) * 0.85
    p.v = clamp(p.v + acc * dt, 0, 53)
    p.pitch = damp(p.pitch, clamp(-acc * 0.0038, -0.06, 0.074) * Math.min(1, p.v / 4), 9, dt)
    p.steer = damp(p.steer, clamp(c.steer, -1, 1), c.steer ? 9 : 11, dt)
    // The rider steers a velocity vector. The road's changing tangent subtracts
    // from the heading error; speed and available lateral grip set turn radius.
    const speed = p.v,
      curve = curvature(p.s)
    const grip = (p.braking ? 15.6 : 18.2) * (p.stun > 0 ? 0.55 : 1)
    const lat = p.steer * Math.min(speed * 1.6, grip)
    const old = p.s
    const ds = (speed * Math.cos(p.yaw) * dt) / (1 - p.x * curve)
    p.s += ds
    p.yaw += (lat / Math.max(1, speed)) * dt - (heading(p.s) - heading(old))
    // Steering damper calms small oscillations without moving the bike to the centre.
    p.yaw = clamp(p.yaw * Math.exp(-dt * (1.73 + Math.max(0, 22 - speed) * 0.085)), -0.79, 0.79)
    p.x += (speed * Math.sin(p.yaw) + p.shove) * dt
    p.tilt = damp(p.tilt, -Math.atan(lat / 15.5) * Math.min(speed / 9, 1) + p.shove * 0.034, 8.4, dt)
    if (Math.abs(p.x) > 4.99) {
      const dir = -Math.sign(p.x)
      p.x = -dir * 4.94
      const lateral = Math.abs(speed * Math.sin(p.yaw) + p.shove)
      this.impact(p, '擦碰护栏', dir, lateral > 5.3 || speed > 32)
      if (!p.fall) p.yaw = dir * 0.15
    }
  }
  private rival(b: Bike, i: number, dt: number) {
    const p = this.you,
      old = b.s
    const radius = Math.abs(curvature(b.s + b.v * 0.41))
    const limit = Math.min([32, 33, 31][i], Math.sqrt([9.3, 10.2, 9.8][i] / Math.max(radius, 0.0001)))
    const accel = clamp((limit - b.v) * 3.1, -15, [9.8, 9.6, 9.2][i])
    b.braking = accel < -2
    b.v = clamp(b.v + accel * dt, 0, 35)
    b.s += b.v * dt
    if (old < LENGTH && b.s >= LENGTH) b.finish = this.time + (LENGTH - old) / b.v
    let lane = b.home + Math.sin(this.time * 1.7 + i) * 0.4 + curvature(b.s + 9) * 23
    if (!p.fall && Math.abs(b.s - p.s) < 3.4 && b.hit <= 0 && b.cool <= 0.65) {
      const side = b.x > p.x ? 1 : -1
      const moveIn = i === 0 || this.time > 2
      if (moveIn) lane = p.x + side * 1.22
    }
    for (const car of this.cars) {
      if (
        car.s - b.s > -4 &&
        car.s - b.s < Math.max(15, (b.v - car.v) * 1.12) &&
        Math.abs(lane - car.x) < 2
      )
        lane = car.x - Math.sign(car.x) * 2.3
    }
    for (const other of this.pack) {
      if (
        other !== b &&
        !other.fall &&
        other.s > b.s &&
        other.s - b.s < 4 &&
        Math.abs(lane - other.x) < 1.16
      )
        lane = other.x + (b.x > other.x ? 1 : -1) * 1.25
    }
    const lateral = clamp((lane - b.x) * 3, -5.5, 5.5) + b.shove
    b.x = clamp(b.x + dt * lateral, -4.86, 4.86)
    b.yaw = damp(b.yaw, Math.atan2(lateral, Math.max(8, b.v)), 9, dt)
    b.tilt = damp(
      b.tilt,
      clamp(-Math.atan((curvature(b.s) * b.v * b.v) / 14) - lateral * 0.09, -0.76, 0.76),
      8,
      dt,
    )
    if (Math.abs(b.x) > 4.75 && Math.abs(b.shove) > 2.5) this.impact(b, '', -Math.sign(b.x), true)
  }
  private fight(b: Bike, target: Bike, dt: number) {
    if (b.swing <= contact || b.swing - dt > contact || !inPlay(target) || !inPlay(b)) return
    const dir = Math.sign(target.x - b.x)
    if (dir !== b.side || !between(b, target, 1.78, 1.78)) return
    const perfect = target.guard > 0 && target.guard < 0.24
    const blocked = target.guard > 0
    this.sparks((target.s + b.s) * 0.5, (target.x + b.x) * 0.5, 1.27, dir)
    if (blocked) {
      this.events.push(perfect ? 'parry' : 'block')
      if (target === this.you) {
        this.blocks++
        this.notify(perfect ? '精准格挡 · 反击' : '格挡')
        if (perfect) this.fuel = Math.min(1, this.fuel + 0.18)
      } else this.notify('对手格挡')
      target.stamina = Math.max(0, target.stamina - 0.23)
      b.shove = -dir * (perfect ? 3.2 : 1.2)
      if (perfect) {
        target.counter = 0.92
        b.cool = 1.22
        b.hit = 0.4
        b.hurtSide = -dir
        b.swing = 0
      }
      return
    }
    const counter = b.counter > 0
    target.hurtSide = dir
    target.shove = dir * (counter ? 9 : 5)
    target.hit = 0.47
    target.swing = 0
    target.balance = Math.max(0, target.balance - (counter ? 100 : b === this.you ? 52 : 36))
    target.v *= counter ? 0.53 : 0.89
    this.shake = 0.46
    this.events.push('impact')
    if (b === this.you) {
      this.hits++
      this.fuel = Math.min(1, this.fuel + 0.11)
      this.notify('命中  ·  ' + this.hits)
    } else {
      this.flash = 0.38
      this.notify('受到撞击')
    }
    if (target.balance === 0) {
      this.crash(target, dir)
      if (b === this.you) {
        this.knockouts++
        this.notify(counter ? '反击击倒' : '击倒对手')
      }
    }
    b.counter = 0
  }
  private traffic(b: Bike, car: { s: number; x: number; v: number }, dt: number) {
    if (!inPlay(b) || Math.abs(b.s - car.s) > 3.2) return
    const dx = b.x - car.x
    if (Math.abs(dx) < 1.48 && Math.abs(b.s - car.s) < 2.88) {
      const side = dx >= 0 ? 1 : -1
      this.impact(b, '碰撞减速', side, Math.abs(car.v - b.v) > 13 || (Math.abs(dx) < 0.82 && b.v > 10))
      if (!b.fall) b.x = clamp(car.x + side * 1.55, -4.94, 4.94)
    } else if (
      b === this.you &&
      car.s <= b.s &&
      b.s - car.s < (b.v - car.v) * dt &&
      Math.abs(dx) < 2.35 &&
      b.stun <= 0
    ) {
      this.events.push('pass')
      this.notify('擦身而过 · 补充冲刺')
      this.fuel = Math.min(1, this.fuel + 0.14)
    }
  }
  tick(dt: number, c: Controls) {
    if (this.phase === 'pause') return
    this.clock += dt
    if (this.phase === 'grid') return
    if (this.phase === 'count') {
      const before = Math.ceil(this.count / 0.75)
      this.count = approach(this.count, dt)
      if (this.count < 1e-8) {
        this.count = 0
        this.phase = 'run'
        this.events.push('go')
      } else if (Math.ceil(this.count / 0.75) < before) this.events.push('beep')
      return
    }
    const p = this.you
    this.shake = approach(this.shake, dt * 2.7)
    this.flash = approach(this.flash, dt * 2.1)
    this.noteLife = approach(this.noteLife, dt)
    if (this.phase === 'finish') {
      this.roll += dt
      p.v = damp(p.v, 0, 2.8, dt)
      this.coast += p.v * dt
      p.tilt *= Math.exp(-6 * dt)
      p.yaw *= Math.exp(-6 * dt)
      p.pitch = 0
      p.swing = p.guard = p.hit = 0
      return
    }
    if (this.time === 0 && !c.gas) return
    this.brakeWarning = this.bend?.slow === true
    const old = p.s
    for (const car of this.cars) car.s = clamp(car.s + car.v * dt, -20, 300)
    const riders = [p, ...this.pack]
    for (const [i, b] of riders.entries()) {
      if (b.fall) {
        this.recover(b)
        continue
      }
      if (b.s >= 280) continue
      b.shove *= Math.exp(-4 * dt)
      b.cool = approach(b.cool, dt)
      b.hit = approach(b.hit, dt)
      b.stun = approach(b.stun, dt)
      b.invulnerable = approach(b.invulnerable, dt)
      b.counter = approach(b.counter, dt)
      b.guardLock = approach(b.guardLock, dt)
      const defend = i === 0 ? c.guard : i === 2 && p.swing > 0.24 && between(p, b) && b.cool < 0.01
      const guard = defend && b.guardLock <= 0 && b.swing === 0 && b.hit === 0 && b.stun <= 0
      if (guard) {
        const attacker = b === p ? (this.threat ?? this.nearest) : p
        if (attacker) b.guardSide = attacker.x < b.x ? -1 : 1
        b.guard += dt
        b.stamina = Math.max(0, b.stamina - dt * 0.48)
        if (b.stamina === 0) {
          b.guardLock = 1.1
          if (i === 0) this.notify('格挡耗尽', 0.58)
        }
      } else {
        if (b.guard) b.guardLock = Math.max(b.guardLock, 0.21)
        b.guard = 0
        b.stamina = Math.min(1, b.stamina + dt * 0.38)
      }
      if (i === 0) this.drive(dt, c)
      else this.rival(b, i - 1, dt)
      if (!b.fall) for (const car of this.cars) this.traffic(b, car, dt)
    }
    if (c.attack && !this.lastAttack && inPlay(p) && p.cool <= 0 && !p.guard && p.hit <= 0) {
      const target = this.nearest
      this.swingTarget = target
      p.side = target ? Math.sign(target.x - p.x) : Math.sign(c.steer) || -1
      p.swing = attackTime
      p.cool = 0.55
      this.events.push('swish')
    }
    this.lastAttack = c.attack
    if (inPlay(p))
      for (const [i, b] of this.pack.entries()) {
        if (!inPlay(b)) continue
        const ds = b.s - p.s,
          dx = Math.abs(b.x - p.x),
          side = Math.sign(b.x - p.x) || 1
        if (Math.abs(ds) < 1.62 && dx < 0.97) {
          b.x = clamp(p.x + side * 0.97, -4.97, 4.97)
          p.x = b.x - side * 0.97
          if (ds > 1.12 && p.v > b.v + 12) {
            this.impact(p, '碰撞减速', -side, true)
            break
          }
          if (ds > 1.15) p.v = Math.min(p.v, b.v + 0.4)
        }
        if (
          !this.threat &&
          p.hit <= 0 &&
          b.swing === 0 &&
          this.time > 1.32 + i * 0.35 &&
          between(p, b, 1.48, 1.61) &&
          b.cool <= 0 &&
          b.hit <= 0 &&
          !b.guard
        ) {
          b.swing = attackTime + windup
          b.side = -side
          b.cool = 2.35 + i * 0.42
        }
        if (b === this.swingTarget) this.fight(p, b, dt)
        this.fight(b, p, dt)
        if (p.fall) break
      }
    for (const b of riders) b.swing = approach(b.swing, dt)
    if (p.s >= LENGTH && !p.fall) {
      p.finish = this.time + dt * clamp((LENGTH - old) / (p.s - old), 0, 1)
      this.time = p.finish
      p.s = LENGTH
      p.braking = false
      this.phase = 'finish'
      this.boosting = false
      this.events.push('finish')
    } else this.time += dt
  }
}
