import type { Bike, Sprint } from './race.ts'
import type { HangingChain } from './gear-motion.ts'
import type { Pickup } from './gear.ts'

// Only copy display data. Never keep the physics world, rigid bodies, event
// listeners or mutable simulation vectors alive in a recording.
const links = (source: HangingChain | null) =>
  source && { points: source.points.map((p) => p.clone()) }
function recordBike(b: Bike) {
  const f = b.fall
  const gear = b.gear && { ...b.gear }
  return {
    ...b,
    posture: { ...b.posture },
    aim: b.aim?.clone() ?? null,
    gear,
    swingGear: b.swingGear === b.gear ? gear : b.swingGear && { ...b.swingGear },
    chain: links(b.chain),
    fall: f && {
      age: f.age,
      rock: f.rock,
      s: f.s,
      x: f.x,
      riderS: f.riderS,
      riderX: f.riderX,
      turn: f.turn,
      spin: f.spin,
      rotation: f.rotation.clone(),
      position: f.position.clone(),
      joints: f.joints.map((j) => ({ pos: j.pos.clone() })),
    },
  }
}
function recordItem({ s, x, gear, launch }: Pickup) {
  return {
    s,
    x,
    gear: { ...gear },
    launch: launch && {
      at: launch.at,
      settled: launch.settled,
      position: launch.position.clone(),
      chain: links(launch.chain),
    },
  }
}
export type RaceView = Pick<
  Sprint,
  | 'clock'
  | 'time'
  | 'distance'
  | 'phase'
  | 'coast'
  | 'roll'
  | 'place'
  | 'boosting'
  | 'burst'
  | 'you'
  | 'pack'
  | 'cars'
> & { gear: Pick<Sprint['gear'], 'items'> }
function snapshot(r: Sprint): RaceView {
  const origin = r.you.fall?.s ?? r.you.s
  // The visual subset of the pose does not expose the solver in playback.
  return {
    clock: r.clock,
    time: r.time,
    distance: r.distance,
    phase: 'run',
    coast: 0,
    roll: 0,
    place: r.place,
    boosting: r.boosting,
    burst: { ...r.burst },
    you: recordBike(r.you) as Bike,
    pack: r.pack.map(recordBike) as Bike[],
    cars: r.cars.map((c) => ({ ...c })),
    gear: {
      items: r.gear.items
        .filter((item) => Math.abs(item.s - origin) < 150)
        .map(recordItem) as Pickup[],
    },
  }
}
export class Tape {
  frames: RaceView[] = []
  clashes: number[] = []
  private previousImpact = -1
  private next = 0
  record(r: Sprint) {
    if ((r.phase !== 'run' && r.phase !== 'finish') || r.time === 0) return
    const clash = r.impactAt > this.previousImpact
    if (r.time + 1e-7 < this.next && !clash && r.phase !== 'finish') return
    if (clash) {
      this.previousImpact = r.impactAt
      this.clashes.push(r.time)
    }
    this.frames.push(snapshot(r))
    this.next = r.time + 1 / (r.you.fall || r.you.swing || r.you.hit || r.threat ? 60 : 30)
    if (this.frames.length > 5400) {
      this.frames.splice(0, 300)
      this.clashes = this.clashes.filter((t) => t >= this.from)
    }
  }
  get from() {
    return this.frames[0].time
  }
  get to() {
    return this.frames[this.frames.length - 1].time
  }
  at(time: number) {
    let low = 0,
      high = this.frames.length - 1
    while (low < high) {
      const mid = Math.ceil((low + high) / 2)
      if (this.frames[mid].time <= time) low = mid
      else high = mid - 1
    }
    return this.frames[low]
  }
}
