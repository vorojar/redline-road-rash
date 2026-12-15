import { entry } from './lineup.ts'
import { HangingChain } from './gear-motion.ts'
import { GearRace, freshGear, gearInfo, type Gear, type GearCue, type Kind } from './gear.ts'
import { pace, boostSpeed } from './powertrain.ts'
import { strikeContact } from './contact.ts'
import type { Vector3 } from 'three'
import { assistedRide } from './assist.ts'
import { stance, animate, pose, handoffDuration, heldGear } from './motion.ts'
import { Circuit, type Hit, type Car } from './physics.ts'
import { ride } from './drive.ts'
import { at, wrap, locate, elevation } from './road.ts'
import { curvature, heading, turns, bendLimit } from './track.ts'
import { Tumble, RECOVERY, STEP } from './tumble.ts'
import { LENGTH } from './layout.ts'
export { LENGTH }
export type Phase = 'grid' | 'count' | 'run' | 'pause' | 'finish'
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x))
export const damp = (a: number, b: number, k: number, h: number) =>
  a + (b - a) * (1 - Math.exp(-k * h))
export const control = () => ({
  gas: false,
  brake: false,
  steer: 0,
  boost: false,
  attack: false,
  guard: false,
  drift: false,
  reset: false,
})
export type Controls = ReturnType<typeof control>
export type Cue =
  | GearCue
  | `move-${Kind}`
  | `hit-${Kind}`
  | 'chain-tick'
  | 'beep'
  | 'go'
  | 'swish'
  | 'impact'
  | 'kick'
  | 'crash'
  | 'finish'
  | 'pass'
  | 'boost'
  | 'block'
  | 'parry'
  | 'fall'
  | 'wake'
export { STEP }
const bike = (s: number, x: number, kind?: Kind) => ({
  gear: kind ? freshGear(kind) : null,
  acquired: -10,
  pilot: 0,
  model: 0,
  chain: null as HangingChain | null,
  gripSide: 1,
  passLeft: 0,
  swingGear: null as Gear | null,
  rush: 0,
  s,
  x,
  v: 0,
  yaw: 0,
  course: heading(s),
  worldX: at(s, x).x,
  worldZ: at(s, x).z,
  reverseHold: 0,
  slide: 0,
  slip: 0,
  rate: 0,
  fork: 0,
  compression: 0,
  travel: 0,
  unstable: 0,
  posture: { ...stance(), carry: kind ? 1 : 0 },
  steer: 0,
  tilt: 0,
  pitch: 0,
  braking: false,
  home: x,
  finish: Infinity,
  hit: 0,
  shove: 0,
  swing: 0,
  landed: false,
  remainingAtContact: 0,
  aim: null as Vector3 | null,
  zone: 'upper' as 'upper' | 'lower' | 'head',
  kick: false,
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
function beginMove(b: Bike, side: number, delay: number, kick: boolean) {
  b.side = side
  b.aim = null
  b.landed = false
  b.remainingAtContact = 0
  b.swingGear = b.gear
  b.kick = !b.swingGear && kick
  b.swing = attackTime + delay
  if (b.swingGear && b.gripSide !== side) {
    b.gripSide = side
    b.passLeft = handoffDuration
  }
}

export class Sprint {
  assisted: boolean
  distance: number
  gear: GearRace
  constructor(assisted = true, distance = LENGTH) {
    this.distance = distance
    this.gear = new GearRace(distance)
    if (distance > 200)
      this.pack.push(
        bike(9.8, 0.25, 'iron'),
        bike(13, -2.32, 'chain'),
        bike(16.5, 2.75, 'wood'),
        bike(21, -0.85, 'wood'),
      )
    this.assisted = assisted
  }
  combo = 0
  comboLife = 0
  buffer = 0
  #field?: Circuit
  get field() {
    return (this.#field ??= new Circuit(this.distance))
  }
  dress(pilot: number, model: number) {
    const riders = [this.you, ...this.pack]
    for (const [i, b] of riders.entries()) {
      b.pilot = entry(i, pilot) % 4
      b.model = entry(i, model) % 3
    }
  }
  dispose() {
    this.#field?.dispose()
    this.#field = undefined
  }
  lastReset = false
  resets = 0
  lastContact = ''
  hazard = ''
  crashLabel = ''
  phase: Phase = 'grid'
  previous: Phase = 'grid'
  time = 0
  count = 0
  clock = 0
  roll = 0
  coast = 0
  you = bike(0, 0.65)
  pack = [bike(0.78, -0.64, 'wood'), bike(3.6, 2.88, 'iron'), bike(6.2, -2.92, 'chain')]
  cars: Car[] = [
    { s: 73, x: 3.56, v: 7.1 },
    { s: 151, x: -3.83, v: -11 },
    { s: 233, x: -3.45, v: -7.5 },
  ]
  fuel = 1
  boosting = false
  shake = 0
  flash = 0
  hitStop = 0
  impactAt = -1
  impactSide = 0
  hits = 0
  impacts = 0
  falls = 0
  blocks = 0
  knockouts = 0
  burst = { effect: null as Kind | null, at: -10, s: 0, x: 0, y: 0, side: 0 }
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
      1 +
      this.pack.filter((b) => (Number.isFinite(p.finish) ? b.finish < p.finish : b.s > p.s)).length
    )
  }
  get nearest() {
    const p = this.you
    let target: Bike | undefined,
      score = Infinity
    if (!inPlay(p)) return
    for (const b of this.pack) {
      const d = Math.abs(b.x - p.x) + Math.abs(b.s - p.s)
      if (inPlay(b) && (this.assisted ? between(p, b, 2.55, 2.55) : between(p, b)) && d < score) {
        target = b
        score = d
      }
    }
    return target
  }
  get threat() {
    if (!inPlay(this.you)) return
    return this.pack.find((b) => !b.landed && b.swing > contact && between(b, this.you, 2.5, 2.35))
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
    this.dispose()
    const { pilot, model } = this.you
    Object.assign(this, new Sprint(this.assisted, this.distance))
    if (this.distance > 200) this.dress(pilot, model)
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
    this.burst = { effect: null, at: this.clock, s, x, y, side }
  }
  crash(b: Bike, side: number, velocity?: Hit['velocity']) {
    if (!inPlay(b)) return
    this.gear.drop(this, b)
    this.field.removeBike(b)
    b.fall = new Tumble(
      this.field,
      b.s,
      b.x,
      b.v,
      side,
      b.tilt,
      b.yaw,
      pose(b, this.clock, false),
      velocity,
    )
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
  impact({ b, kind: reason, side, hard, velocity, loss, point, traffic }: Hit) {
    if (this.assisted && b === this.you && inPlay(b) && reason === 'Rider' && loss < 10) {
      if (b.stun <= 0) {
        b.shove = side * 2.3
        b.stun = 0.13
        b.v *= 0.975
        this.shake = Math.max(this.shake, 0.13)
      }
      return
    }
    if (!inPlay(b) || (b.stun > 0 && !hard)) return
    b.stun = 0.52
    if (b === this.you) {
      this.hazard = ''
      this.crashLabel = traffic ?? (reason === 'Rider' ? 'Rider collision' : reason + ' impact')
      if (point) {
        const atHit = locate(point, b.s)
        this.sparks(atHit.s, atHit.x, point.y - elevation(atHit.s), side)
      } else this.sparks(b.s, b.x, 0.54, side)
      if (traffic) {
        this.hitStop = hard ? 0.071 : 0.023
        this.impactAt = this.clock
        this.impactSide = side * (hard ? 1.3 : 0.61)
        this.comboLife = this.buffer = 0
        b.swing = 0
      }
      this.lastContact = reason
      this.impacts++
      this.shake = 0.75
      this.flash = 0.36
      this.boosting = false
      if (!hard) {
        this.notify(traffic ? 'Glancing hit · Speed lost' : this.crashLabel)
        this.events.push('crash')
      }
    }
    if (hard) {
      this.crash(b, side, velocity)
      return
    }
    const retained = traffic ? clamp(0.96 - loss * 0.048, 0.64, 0.94) : 0.64
    b.v = Math.sign(b.v) * Math.min(Math.abs(b.v) * retained, velocity.length())
    b.shove = side * 3.5
    if (velocity.length() > 0.75) {
      const sign = Math.sign(b.v) || 1
      b.course = wrap(Math.atan2(velocity.x * sign, -velocity.z * sign) + side * 0.074 * sign)
    }
    b.slip = 0
    b.yaw = wrap(b.course - heading(b.s))
    b.rate = 0
    b.steer = side * 0.18
    b.hit = 0.35
    b.hurtSide = side
  }
  private recover(b: Bike, gas: boolean) {
    const f = b.fall!
    if (f.age < RECOVERY) return
    f.dispose()
    this.rejoin(b, Math.min(this.distance - 3, Math.max(0, f.origin)))
    if (b === this.you && !gas) b.v = 0
  }
  private rejoin(b: Bike, station: number) {
    this.field.removeBike(b)
    // Check the corridor through the first 0.8s, including both halves
    // of a wreck. If all lanes are occupied, move back, never forward.
    const obstacles = this.cars.map((o) => ({ ...o, width: 1.84, length: 3.8 }))
    for (const rider of [this.you, ...this.pack]) {
      if (rider === b) continue
      const f = rider.fall
      if (f)
        obstacles.push(
          { s: f.s, x: f.x, v: 0, width: 1.8, length: 2.5 },
          { s: f.riderS, x: f.riderX, v: 0, width: 1.6, length: 2.3 },
        )
      else obstacles.push({ s: rider.s, x: rider.x, v: rider.v, width: 1.29, length: 2.5 })
    }
    let clear = 0,
      best = -Infinity,
      selected = station
    for (const back of [0, 4, 8, 12]) {
      const start = Math.max(0, station - back)
      for (const x of [0, 1.95, -1.95, 3.45, -3.45]) {
        let safety = 1
        for (const o of obstacles) {
          const gap = o.s - start,
            end = gap + (o.v - 10) * 0.8
          const dz = gap * end < 0 ? 0 : Math.min(Math.abs(gap), Math.abs(end))
          safety = Math.min(safety, Math.max(dz - o.length, Math.abs(x - o.x) - o.width))
        }
        const score = safety - Math.abs(x) * 0.11 - back * 0.055
        if (score > best) {
          selected = start
          clear = x
          best = score
        }
      }
      if (best >= 0.05) break
    }
    station = selected
    const { home, gear, acquired, pilot, model } = b
    Object.assign(b, bike(station, clear), {
      home,
      gear,
      acquired,
      pilot,
      model,
      v: 7.5,
      invulnerable: 1.1,
    })
    if (b === this.you) {
      this.brakeWarning = false
      this.events.push('wake')
      this.notify('Back on track', 0.68)
    }
  }
  private drive(dt: number, c: Controls) {
    const p = this.you
    const assisted = this.assisted ? assistedRide(this, c, dt) : null
    const active = assisted
      ? assisted.boost
      : p.v >= 0 &&
        !c.drift &&
        c.boost &&
        this.fuel > 0 &&
        c.gas &&
        !c.brake &&
        p.guard <= 0 &&
        p.stun <= 0
    if (active && !this.boosting && this.clock - this.lastBoost > 0.35) {
      this.lastBoost = this.clock
      this.events.push('boost')
    }
    this.boosting = active
    if (active) this.fuel = approach(this.fuel, dt / 1.75)
    const velocity = assisted?.velocity ?? ride(p, c, active, dt)
    this.field.prepare(p, velocity)
  }
  private rival(b: Bike, i: number, dt: number) {
    const p = this.you,
      old = b.s
    const radius = Math.abs(curvature(b.s + b.v * 0.41))
    const express = b.s > 191
    const group = i % 3
    // Rotate the lead, both flanks and the chasers. Change target speeds
    // through the normal acceleration model, never teleport back to the rider.
    const duel = this.assisted && p.s > 200 && p.s < this.distance - 180
    const slot = (i + Math.floor(this.time / 7)) % 7
    const offset = [0.3, -0.4, 7, -9, 17, 31, -23][slot]
    const gap = p.s - b.s
    const drafting = duel && gap > 8 && b.v > 36 && p.v > 40
    const limit = express
      ? pace(b.s, b.v, b.rush > 0 || drafting) + [0.6, 1.2, -0.4, 0.2, -0.8, 0.85, -0.35][i]
      : Math.min([32, 33, 31][group], Math.sqrt([9.3, 10.2, 9.8][group] / Math.max(radius, 0.0001)))
    const regroup =
      gap < -30 &&
      p.v > 10 &&
      i >= 3 &&
      !p.fall &&
      this.pack.every((o) => o.fall || Math.abs(o.s - p.s) > 12)
    const pursuit = duel ? clamp((gap + offset) * 0.66, regroup ? -19 : -7, 10) : 0
    const accel = clamp(
      (limit + pursuit - b.v) * 3.1,
      express ? -22 : -15,
      express ? (drafting ? 21 : 15) : [9.8, 9.6, 9.2][group],
    )
    b.braking = accel < -2
    b.v = clamp(b.v + accel * dt, 0, express ? boostSpeed : 35)

    let lane = b.home + Math.sin(this.time * 1.7 + i) * 0.4 + curvature(b.s + 9) * 23
    if (duel && slot < 2 && Math.abs(gap) < 13 && !p.fall && !b.hit) {
      const flank = Math.abs(gap) < 3.2 ? Math.sign(b.x - p.x) || 1 : slot === 0 ? -1 : 1
      lane = p.x + flank * (b.cool > 0.6 ? 1.9 : 1.08)
    } else if (!p.fall && Math.abs(b.s - p.s) < 3.4 && b.hit <= 0 && b.cool <= 0.65) {
      const side = b.x > p.x ? 1 : -1
      const moveIn = i === 0 || this.time > 2
      if (moveIn) lane = p.x + side * (this.assisted ? 1.04 : 1.22)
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
    if (express) lane = clamp(lane, -4.38, 4.38)
    const lateral = clamp((lane - b.x) * 3, -5.5, 5.5) + b.shove
    const a = heading(old + b.v * dt * 0.5)
    const v = b.v * (1 - b.x * curvature(old))
    b.course = a + Math.atan2(lateral, Math.max(7, v))
    b.pitch = damp(b.pitch, -accel * 0.003, 9, dt)
    b.fork = curvature(b.s) * 1.58
    this.field.prepare(b, {
      x: v * Math.sin(a) + lateral * Math.cos(a),
      z: -v * Math.cos(a) + lateral * Math.sin(a),
    })
    b.yaw = damp(b.yaw, Math.atan2(lateral, Math.max(8, b.v)), 9, dt)
    b.tilt = damp(
      b.tilt,
      clamp(-Math.atan((curvature(b.s) * b.v * b.v) / 14) - lateral * 0.09, -0.76, 0.76),
      8,
      dt,
    )
  }
  private fight(b: Bike, target: Bike) {
    if (b.swing < (b === this.you ? 0.18 : contact) || b.landed || !inPlay(target) || !inPlay(b))
      return
    const dir = Math.sign(target.x - b.x)
    if (dir !== b.side || !between(b, target, 1.78, 1.78)) return
    const hit = strikeContact(b, target, this.clock)
    if (!hit) return
    b.landed = true
    b.remainingAtContact = b.swing
    const playerStrike = this.assisted && b === this.you
    const blocked = target.guard > 0 && target.guardSide === -dir
    const perfect = blocked && target.guard < 0.24
    const { s, x } = locate(hit.point, target.s)
    this.sparks(s, x, hit.point.y - elevation(s), dir)
    this.hitStop = blocked
      ? 0.024
      : b.swingGear
        ? gearInfo[b.swingGear.kind].pause
        : b.kick
          ? 0.073
          : 0.048
    this.impactAt = this.clock
    this.impactSide = dir * (blocked ? 0.36 : b.kick ? 1 : 0.73)
    target.zone = hit.zone
    if (blocked) {
      this.events.push(perfect ? 'parry' : 'block')
      if (target === this.you) {
        this.blocks++
        this.notify(perfect ? 'Perfect block · Counter now' : 'Block')
        if (perfect) this.fuel = Math.min(1, this.fuel + 0.18)
      } else this.notify('Attack blocked')
      target.stamina = Math.max(0, target.stamina - 0.23)
      b.shove = -dir * (perfect ? 3.2 : 1.2)
      if (perfect) {
        this.gear.steal(this, b, target, true)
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
    target.shove = dir * (counter ? 9 : playerStrike ? (b.kick ? 6 : 2.3) : 5)
    target.hit = 0.47
    target.swing = 0
    const bonus = this.gear.bonus(this, b, target)
    target.balance = Math.max(
      0,
      target.balance -
        (counter ? 100 : b === this.you ? 52 : this.assisted ? 24 : 36) * (bonus.armor ? 0.54 : 1),
    )
    target.v *= counter ? 0.53 : playerStrike && !b.kick ? 0.97 : 0.89
    this.shake = 0.46
    this.events.push(b.swingGear ? `hit-${b.swingGear.kind}` : b.kick ? 'kick' : 'impact')
    if (b === this.you) {
      this.hits++
      this.fuel = Math.min(1, this.fuel + 0.11)
      this.combo = this.comboLife > 0 ? this.combo + 1 : 1
      this.comboLife = bonus.chain ? 2.65 : 1.45
      this.notify(
        (counter
          ? 'Counter'
          : b.swingGear
            ? gearInfo[b.swingGear.kind].name
            : b.kick
              ? 'Kick'
              : 'Punch') + (this.combo > 1 ? ' · ' + this.combo + '-hit combo' : ' landed'),
      )
      this.shake = b.kick ? 0.75 : 0.54
    } else {
      this.flash = 0.38
      this.notify('Hit taken')
    }
    if (target.balance === 0) {
      if (target === this.you) this.crashLabel = this.lastContact = 'Lost balance'
      this.gear.steal(this, target, b, false)
      this.crash(target, dir)
      if (b === this.you) {
        this.knockouts++
        this.notify(counter ? 'Counter KO' : 'Knockout')
      }
    }
    b.counter = 0
  }
  private passCars(old: number) {
    const b = this.you
    if (!inPlay(b)) return
    for (const car of this.cars) {
      const gap = Math.abs(car.x - b.x)
      if (old < car.s - car.v * STEP && b.s >= car.s && gap > 1.44 && gap < 2.35 && b.stun <= 0) {
        this.events.push('pass')
        this.notify('Near miss · Boost gained')
        this.fuel = Math.min(1, this.fuel + 0.14)
      }
    }
  }
  tick(dt: number, c: Controls) {
    if (this.phase === 'pause') return
    this.clock += dt
    if (this.phase === 'grid') return
    if (this.phase === 'count') {
      for (const b of this.pack)
        if (b.gear?.kind === 'chain') {
          b.chain ??= new HangingChain()
          b.chain.update(b, this.clock, dt)
        }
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
      p.travel += p.v * dt
      this.coast += p.v * dt
      p.tilt *= Math.exp(-6 * dt)
      p.yaw *= Math.exp(-6 * dt)
      p.pitch = 0
      p.swing = p.guard = p.hit = p.steer = p.fork = p.slip = 0
      animate(p, dt)
      return
    }
    // Keep the grid and clock together until the rider actually sets off.
    if (this.time === 0 && (this.assisted ? !c.gas || c.brake : !c.gas && !c.brake)) return
    this.comboLife = approach(this.comboLife, dt)
    this.buffer = approach(this.buffer, dt)
    if (this.assisted && c.attack && !this.lastAttack) this.buffer = 0.32
    if (c.reset && !this.lastReset && !p.fall && p.invulnerable <= 0 && this.time > 0) {
      this.rejoin(p, Math.max(0, Math.min(p.s - 3, this.distance - 3)))
      this.resets++
      p.v = 0
      this.notify('Bike reset')
    }
    this.lastReset = c.reset
    this.brakeWarning = this.bend?.slow === true
    const old = p.s
    for (const car of this.cars) {
      if (p.s - car.s > 50 && p.s + 190 < this.distance && this.time > 0 && this.distance > 200) {
        const ahead = Math.max(
          ...this.cars
            .filter((o) => o !== car && Math.sign(o.v) === Math.sign(car.v))
            .map((o) => o.s),
          p.s,
        )
        this.field.recycleCar(car, Math.max(p.s + 210, ahead + 114))
      }
      this.field.moveCar(car)
    }
    const riders = [p, ...this.pack]
    const previous = riders.map((b) => b.s)
    for (const [i, b] of riders.entries()) {
      if (b.fall) continue
      if (b.s >= this.distance + 70) {
        this.field.removeBike(b)
        continue
      }
      b.shove *= Math.exp(-4 * dt)
      if (this.assisted && b === p && p.s > 200 && !b.hit)
        b.balance = Math.min(100, b.balance + dt * 6)
      b.rush = approach(b.rush, dt)
      b.cool = approach(b.cool, dt)
      b.hit = approach(b.hit, dt)
      b.stun = approach(b.stun, dt)
      b.invulnerable = approach(b.invulnerable, dt)
      b.counter = approach(b.counter, dt)
      b.guardLock = approach(b.guardLock, dt)
      const anticipates = i === 2 || (i === 5 && b.balance < 70) || (i === 7 && this.comboLife > 0)
      const defend =
        i === 0 ? c.guard : anticipates && p.swing > 0.24 && between(p, b) && b.cool < 0.01
      const guard = defend && b.guardLock <= 0 && b.swing === 0 && b.hit === 0 && b.stun <= 0
      if (guard) {
        const attacker = b === p ? (this.threat ?? this.nearest) : p
        if (attacker) b.guardSide = attacker.x < b.x ? -1 : 1
        b.guard += dt
        b.stamina = Math.max(0, b.stamina - dt * 0.48)
        if (b.stamina === 0) {
          b.guardLock = 1.1
          if (i === 0) this.notify('Guard broken', 0.58)
        }
      } else {
        if (b.guard) b.guardLock = Math.max(b.guardLock, 0.21)
        b.guard = 0
        b.stamina = Math.min(1, b.stamina + dt * 0.38)
      }
      if (!this.field.has(b)) b.course = heading(b.s) + b.yaw
      if (i === 0) this.drive(dt, c)
      else this.rival(b, i - 1, dt)
    }
    const hits = this.field.step()
    for (const [i, b] of riders.entries()) {
      if (b.fall) {
        b.fall.advance()
        this.recover(b, c.gas && !c.brake)
        continue
      }
      b.travel += b.v * dt
      const before = previous[i]
      if (i > 0 && before < this.distance && b.s >= this.distance && !Number.isFinite(b.finish))
        b.finish = this.time + (dt * (this.distance - before)) / (b.s - before)
    }
    for (const hit of hits) this.impact(hit)
    if (p.unstable > 0.46 && inPlay(p)) {
      this.crashLabel = this.lastContact = 'Rear slide'
      this.crash(p, -Math.sign(p.slip))
    }
    this.gear.collect(this, riders, previous, dt)
    this.passCars(old)
    if (
      (this.assisted ? this.buffer > 0 : c.attack && !this.lastAttack) &&
      inPlay(p) &&
      p.cool <= 0 &&
      !p.guard &&
      p.hit <= 0
    ) {
      this.buffer = 0
      const target = this.nearest
      this.swingTarget = target
      const side =
        (target ? Math.sign(target.x - p.x) : Math.sign(c.steer)) || (p.gear ? p.gripSide : -1)
      beginMove(
        p,
        side,
        0,
        this.assisted && (p.counter > 0 || (this.comboLife > 0 && this.combo % 2 === 1)),
      )
      p.cool = 0.55
      this.events.push(p.swingGear ? `move-${p.swingGear.kind}` : 'swish')
    }
    this.lastAttack = c.attack
    if (inPlay(p))
      for (const [i, b] of this.pack.entries()) {
        if (!inPlay(b)) continue
        const side = Math.sign(b.x - p.x) || 1
        if (
          !this.threat &&
          p.hit <= 0 &&
          b.swing === 0 &&
          this.time > (this.assisted ? 1.8 : 1.32) + i * 0.35 &&
          between(p, b, 1.48, 1.61) &&
          b.cool <= 0 &&
          b.hit <= 0 &&
          !b.guard
        ) {
          beginMove(b, -side, windup, (i === 2 || i === 5) && b.s > 200)
          b.cool = 2.35 + (i % 3) * 0.42 + (i === 6 ? -0.45 : 0)
        }
        if (b === this.swingTarget) this.fight(p, b)
        this.fight(b, p)
        if (p.fall) break
      }
    for (const b of riders) {
      if (b !== p && b.swingGear && b.swing > attackTime && b.swing - dt <= attackTime)
        this.events.push(`move-${b.swingGear.kind}`)
      if (!b.landed || this.clock !== this.impactAt) {
        b.swing = approach(b.swing, dt)
        b.passLeft = approach(b.passLeft, dt)
      }
      if (!b.fall) {
        const partner = b === p ? this.nearest : p
        const glance =
          partner && !partner.fall && between(b, partner, 3.4, 2.9)
            ? Math.sign(partner.x - b.x) * (partner.s < b.s ? 0.65 : 0.41)
            : 0
        b.posture.glance = damp(b.posture.glance, glance, 7, dt)
        animate(b, dt)
      }
      if (!b.fall && heldGear(b)?.kind === 'chain') {
        b.chain ??= new HangingChain()
        b.chain.update(
          b,
          this.clock,
          dt,
          b.swing > 0 ? (b === p ? this.swingTarget : p) : undefined,
        )
        if (
          b === p &&
          b.chain.rattle(this.clock, dt) &&
          b.swing === 0 &&
          this.clock - b.acquired > 0.22
        )
          this.events.push('chain-tick')
      } else b.chain = null
    }
    if (p.s >= this.distance && old < this.distance && !p.fall && Math.abs(p.x) < 5.7) {
      p.finish = this.time + dt * clamp((this.distance - old) / (p.s - old), 0, 1)
      this.time = p.finish
      p.s = this.distance
      p.braking = false
      this.phase = 'finish'
      this.boosting = false
      this.events.push('finish')
    } else this.time += dt
  }
}
