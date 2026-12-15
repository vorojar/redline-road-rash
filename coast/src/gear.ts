import { LooseGear } from './gear-motion.ts'
import type { Bike, Sprint } from './race.ts'

export const kinds = ['wood', 'iron', 'chain'] as const
export type Kind = (typeof kinds)[number]
export type Gear = { kind: Kind; charges: number }
export const gearInfo = {
  wood: {
    action: 'Sweep',
    pause: 0.058,
    name: 'Wooden Club',
    color: '#ffad36',
    perk: 'Boost on hit',
    help: 'Land a hit to refill your boost meter.',
  },
  iron: {
    action: 'Drive',
    pause: 0.076,
    name: 'Iron Bar',
    color: '#60eaff',
    perk: 'Impact shield',
    help: 'Lose less balance when a rival hits you.',
  },
  chain: {
    action: 'Whirl',
    pause: 0.042,
    name: 'Iron Chain',
    color: '#d097ff',
    perk: 'Fast combos',
    help: 'Recover faster after a hit and keep your combo alive longer.',
  },
} as const
export const capacity = 3
export const freshGear = (kind: Kind): Gear => ({ kind, charges: capacity })
export type GearCue = 'pickup' | 'steal' | 'drop' | Kind
export type Pickup = {
  s: number
  x: number
  gear: Gear
  launch?: LooseGear
}

// Lanes rotate at each row. The first three rows introduce each bonus on
// the racing line. No steering input or changes to traffic avoidance needed.
function spread(distance: number) {
  const items: Pickup[] = []
  const rows = [19, 82, 163]
  while (rows.at(-1)! < distance - 12) rows.push(rows.at(-1)! + 147 + (rows.length % 3) * 17)
  for (const [i, s] of rows.entries()) {
    if (s >= distance - 12) break
    const center = i === 0 ? 0.78 : i % 2 ? -0.18 : 0.25
    for (const lane of [0, -1, 1]) {
      items.push({
        s,
        x: lane === 0 ? center : lane * 3.32,
        gear: freshGear(kinds[(i + lane + 3) % 3]),
      })
    }
  }
  return items
}

export class GearRace {
  items: Pickup[]
  collected = 0
  steals = 0
  message = ''
  messageAt = -10
  messageKind: Kind = 'wood'
  constructor(distance: number) {
    this.items = spread(distance)
  }
  private notice(r: Sprint, kind: Kind, text: string, cue: GearCue) {
    this.message = text
    this.messageKind = kind
    this.messageAt = r.clock
    r.events.push(cue)
  }
  private equip(r: Sprint, b: Bike, item: Gear) {
    b.gear = item
    b.acquired = r.clock
  }
  drop(r: Sprint, b: Bike) {
    const gear = b.gear
    if (!gear) return
    if (b.s >= 0 && b.s < r.distance && Math.abs(b.x) < 5.8) {
      this.items.push({ s: b.s, x: b.x, gear, launch: new LooseGear(b, r.clock) })
    }
    b.gear = null
    b.chain = null
    if (b === r.you) this.notice(r, gear.kind, 'Gear dropped', 'drop')
  }
  // An empty slot can take a KO prize. A perfect block exchanges both
  // slots, preserving the remaining charges even if both items look alike.
  steal(r: Sprint, from: Bike, to: Bike, perfect: boolean) {
    if (!from.gear || (to.gear && !perfect)) return
    const prize = from.gear,
      previous = to.gear
    from.gear = null
    if (previous) this.equip(r, from, previous)
    this.equip(r, to, prize)
    if (to === r.you) {
      this.steals++
      this.notice(r, prize.kind, perfect ? 'Perfect steal' : 'KO steal', 'steal')
    } else if (from === r.you)
      this.notice(r, prize.kind, previous ? 'Gear swapped' : 'Gear stolen', 'drop')
  }
  private spend(r: Sprint, b: Bike) {
    const gear = b.gear!
    if (--gear.charges === 0) {
      b.gear = null
      if (b === r.you) {
        this.messageKind = gear.kind
        this.message = 'Gear depleted'
        this.messageAt = r.clock
      }
    }
  }
  // The bonus belongs to the equipped item at the start of the move.
  // Crossing a pickup mid-animation must not spend the new item's charges.
  bonus(r: Sprint, b: Bike, target: Bike) {
    const item = b.gear
    const armor = target.gear?.kind === 'iron' && b.counter <= 0
    let effect: Kind | null = b.swingGear?.kind ?? null
    if (item && item === b.swingGear && item.kind !== 'iron') {
      effect = item.kind
      if (item.kind === 'wood') {
        if (b === r.you) r.fuel = Math.min(1, r.fuel + 0.32)
        else b.rush = 0.9
      } else {
        b.cool *= 0.55
      }
      this.spend(r, b)
    }
    if (armor) {
      effect = 'iron'
      this.spend(r, target)
      r.events.push('iron')
    }
    r.burst.effect = effect
    return { armor, chain: item?.kind === 'chain' && item === b.swingGear }
  }
  // Evaluate all crossed stations, then resolve by crossing fraction.
  // A bike can only take one item from a row, even on a lane boundary.
  collect(r: Sprint, riders: Bike[], previous: number[], dt: number) {
    let crossed: Map<Bike, number> | undefined
    for (let i = this.items.length - 1; i >= 0; i--) {
      const item = this.items[i],
        launch = item.launch
      if (launch) launch.advance(item, dt, r.distance)
      if (
        launch &&
        (r.clock - launch.at > 8 || item.s < r.you.s - 65 || item.s >= r.distance || item.s < 0)
      ) {
        this.items.splice(i, 1)
        continue
      }
      if (launch && r.clock - launch.at < 0.32) continue
      let winner: Bike | undefined,
        first = Infinity
      for (let j = 0; j < riders.length; j++) {
        const b = riders[j],
          old = previous[j]
        if (b.s < item.s || old >= item.s || b.fall || b.finish !== Infinity) continue
        if (Math.abs(b.x - item.x) > (b === r.you ? 1.44 : 1.04)) continue
        if (
          b.gear &&
          (b !== r.you || b.gear.kind === item.gear.kind) &&
          b.gear.charges >= item.gear.charges
        )
          continue
        if (crossed?.get(b) === item.s) continue
        const fraction = (item.s - old) / (b.s - old)
        if (fraction < first) {
          first = fraction
          winner = b
        }
      }
      if (!winner) continue
      crossed ??= new Map()
      crossed.set(winner, item.s)
      const refill = winner.gear?.kind === item.gear.kind
      this.equip(r, winner, item.gear)
      this.items.splice(i, 1)
      if (winner === r.you) {
        this.collected++
        this.notice(
          r,
          item.gear.kind,
          launch ? 'Recovered' : refill ? 'Recharged' : 'Equipped',
          'pickup',
        )
      }
    }
  }
}
