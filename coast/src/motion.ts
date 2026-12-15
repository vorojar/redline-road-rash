import { pilots, machines } from './lineup.ts'
import { gearFor } from './powertrain.ts'
import type { Bike } from './race.ts'
import { Vector3 as V } from 'three'
const { min, max, abs, exp, sin, cos, PI } = Math
const unit = (x: number) => min(1, max(0, x))
type Key = [time: number, value: number]
function clip(...keys: Key[]) {
  return (time: number) => {
    if (time <= keys[0][0]) return keys[0][1]
    for (let i = 1; i < keys.length; i++) {
      const [t, y] = keys[i],
        [t0, y0] = keys[i - 1]
      if (time <= t) {
        const u = (time - t0) / (t - t0)
        return y0 + (y - y0) * u * u * (3 - 2 * u)
      }
    }
    return keys[keys.length - 1][1]
  }
}
// The pelvis leads the reach. The elbow returns before the shoulder unwinds.
const weight = clip([-0.46, 0], [0.035, -0.35], [0.155, 1], [0.27, 0.92], [0.46, 0])
const cock = clip([-0.46, 0], [-0.13, 0.45], [0.078, 1], [0.188, 0])
const jab = clip([0.066, 0], [0.15, 0.29], [0.224, 1], [0.248, 1], [0.347, 0.28], [0.5, 0])
const chamber = clip([0, 0], [0.12, 1], [0.19, 0.8], [0.238, 0], [0.36, 0.82], [0.5, 0])
// Three arcade animation curves on the same 500 ms clock. The common
// contact beat preserves the original timing of blocks and counters.
const moves = {
  wood: {
    rise: clip([0, 0], [0.108, 0.245], [0.224, 0], [0.315, -0.157], [0.5, 0]),
    reach: clip([0, 0], [0.093, 0.11], [0.22, 1], [0.258, 1], [0.38, 0.16], [0.5, 0]),
    turn: clip([0, 0], [0.08, -0.19], [0.224, 0], [0.305, 0.26], [0.5, 0]),
    roll: clip([0, 0], [0.1, -0.53], [0.254, 0.96], [0.322, 1.22], [0.5, 0]),
    depth: clip([0, 0], [0.091, -0.085], [0.224, 0], [0.32, 0.115], [0.5, 0]),
  },
  iron: {
    rise: clip([0, 0], [0.132, -0.119], [0.224, 0], [0.36, 0.088], [0.5, 0]),
    reach: clip([0, 0], [0.128, 0.08], [0.224, 1], [0.285, 1], [0.423, 0.28], [0.5, 0]),
    turn: clip([0, 0], [0.118, -0.26], [0.224, 0], [0.349, 0.34], [0.5, 0]),
    roll: clip([0, 0], [0.13, 0.22], [0.226, 1.32], [0.35, 1.16], [0.5, 0]),
    depth: clip([0, 0], [0.107, -0.26], [0.224, 0], [0.311, 0.215], [0.5, 0]),
  },
  chain: {
    rise: clip(
      [0, 0],
      [0.085, 0.055],
      [0.138, -0.13],
      [0.224, 0],
      [0.295, 0.259],
      [0.415, 0.04],
      [0.5, 0],
    ),
    reach: clip([0, 0], [0.117, 0.24], [0.2, 1], [0.246, 1], [0.314, 0.36], [0.5, 0]),
    turn: clip([0, 0], [0.075, 0.18], [0.15, -0.18], [0.224, 0], [0.285, 0.18], [0.473, 0]),
    roll: clip([0, 0], [0.105, 0.55], [0.23, 1], [0.34, -0.16], [0.5, 0]),
    depth: clip([0, 0], [0.081, 0.215], [0.165, -0.156], [0.224, 0], [0.295, 0.093], [0.5, 0]),
  },
}

// Geometry shared by the handheld mesh, the trail and the arcade hitbox.
export const propScale = 0.74
export const gripOffset = 0.326
export const markerDistance = (gripOffset + 0.407) * propScale
export const handoffDuration = 0.16
export function heldGear(b: Bike) {
  // Let the last charge finish its visible follow-through. A crash,
  // theft or interruption immediately releases the previous prop.
  if (b.swing > 0 && b.swingGear && (b.gear || b.swingGear.charges === 0)) return b.swingGear
  return b.gear
}
export function carryingSide(b: Bike) {
  return b.passLeft > handoffDuration / 2 ? -b.gripSide : b.gripSide
}
const heel = clip([0.118, 0], [0.167, 0.28], [0.223, 1], [0.268, 1], [0.398, 0])
const torso = clip([-0.46, 0], [0.063, -0.42], [0.197, 1], [0.267, 0.96], [0.423, -0.095], [0.5, 0])
const stagger = clip([0, 0], [0.16, 0.16], [0.31, 0.72], [0.4, 1], [0.47, 0])
const snap = clip([0, 0], [0.13, -0.12], [0.29, 0.33], [0.38, 1], [0.47, 0])
const plant = clip([0, 1], [1.4, 0.97], [3.5, 0.46], [6.6, 0])
const crouch = clip([0, 0], [7, 0.22], [20, 0.51], [35, 0.94], [48, 1])
const remount = clip([0, 0.84], [0.15, 1], [0.41, 0.05], [0.55, -0.1], [0.76, 0])
const change = clip([0, 0], [0.055, 1], [0.12, 0.48], [0.23, 0])
export const stance = () => ({
  foot: 1,
  glance: 0,
  load: 0,
  sway: 0,
  brace: 0,
  guard: 0,
  carry: 0,
  hang: 0,
  crouch: 0,
  look: 0,
  back: 0,
  step: 0,
  gear: 0,
  shift: 0.3,
})
export function animate(b: Bike, dt: number) {
  const a = b.posture
  const blend = (v: number, target: number, speed: number) =>
    v + (target - v) * (1 - exp(-speed * dt))
  const gear = gearFor(max(0, b.v), a.gear)
  if (gear > a.gear) a.shift = 0
  a.gear = gear
  a.shift += dt
  a.step = (a.step + min(2.4, max(0, -b.v) * 1.24) * dt) % 1
  a.back = blend(a.back, b.v < -0.08 ? 1 : 0, 11)
  a.foot = blend(a.foot, plant(b.v), b.v > 2 ? 11 : 21)
  a.brace = blend(a.brace, b.braking ? unit(b.v / 6) : 0, 15)
  a.carry = blend(a.carry, heldGear(b) ? 1 : 0, 21)
  a.guard = blend(a.guard, b.guard > 0 ? 1 : 0, b.hit ? 32 : 24)
  a.hang = blend(a.hang, (-b.tilt * 0.83 + b.steer * 0.23) * unit(abs(b.v) / 8), 9)
  a.crouch = blend(a.crouch, unit(crouch(b.v) - b.pitch * 2.5 - 0.23 * a.guard), 7)
  a.load = blend(a.load, max(-1, min(1, b.compression * 32 + b.pitch * 6)), 8)
  a.sway = blend(a.sway, b.hurtSide * stagger(b.hit), b.hit > 0.32 ? 16 : 8)
  a.look = blend(a.look, b.steer * 0.42 + a.hang * 0.33 + b.slip * 0.65, 13)
}

const up = new V(0, 1, 0)
export function pose(b: Bike, time: number, winning: boolean) {
  const a = b.posture
  const rider = pilots[b.pilot]
  const equipped = heldGear(b)
  const move =
    b.swing > 0 && b.swingGear && equipped === b.swingGear ? moves[b.swingGear.kind] : null
  // On contact, stop the outward curve at the actual contact frame.
  // Ease back to the riding pose. A miss follows the complete clip.
  const stopped = move && b.landed && b.remainingAtContact > 0
  const phase = 0.5 - (stopped ? b.remainingAtContact : b.swing)
  const u = stopped ? unit(1 - b.swing / b.remainingAtContact) : 0
  const weightLeft = (1 - u) ** 2
  const side = carryingSide(b)
  const pass = 0.5 - 0.5 * cos((2 * PI * b.passLeft) / handoffDuration)
  const rise = move ? move.rise(phase) * weightLeft : 0
  const turn = move ? move.turn(phase) * weightLeft : 0
  const wind = b.swing > 0 ? cock(phase) * weightLeft : 0,
    extension = move ? move.reach(phase) * weightLeft : b.kick ? heel(phase) : jab(phase),
    transfer = weight(phase) * weightLeft,
    rotation = torso(phase) * weightLeft
  const shield = b.gear?.kind === 'iron' ? a.guard : 0
  const recoil = stagger(b.hit),
    whiplash = snap(b.hit) * (b.zone === 'head' ? 1.3 : b.zone === 'lower' ? 0.48 : 1),
    mount = remount(1.1 - b.invulnerable),
    shift = change(a.shift)
  const breath = sin(time * 2.8) * 0.009 * (1 - 0.76 * a.crouch)
  const victory = winning ? unit(time * 2) : 0
  const inside = a.hang,
    low =
      a.crouch - 0.36 * victory + (b.model === 1 ? 0.29 : b.model === 2 ? -0.09 : 0) - a.load * 0.12
  const stride = a.step
  const strideShift = a.back * sin(stride * PI * 2)
  const hips = new V(
    b.side * transfer * (b.kick ? 0.137 : 0.079) +
      b.hurtSide * recoil * (b.zone === 'lower' ? 0.103 : 0.034) +
      inside * 0.145 -
      0.05 * a.foot * (1 - a.back) +
      strideShift * 0.026,
    0.937 + 0.033 * transfer - 0.025 * a.foot + 0.065 * mount + 0.013 * abs(strideShift),
    0.286 - 0.024 * a.load + low * 0.058 - 0.048 * a.brace + 0.03 * mount,
  )
  const twist =
    b.side * rotation * (b.kick ? -0.39 : 0.37) +
    b.hurtSide * (b.zone === 'lower' ? -0.32 : 0.51) * recoil +
    b.guardSide * (0.33 * a.guard + 0.1 * shield) +
    b.side * turn -
    0.14 * a.glance -
    0.13 * inside -
    0.35 * a.back
  const shoulders = new V(
    inside * 0.228 +
      b.side * (b.kick ? -0.1 : 0.268) * rotation +
      b.hurtSide * 0.175 * recoil +
      a.sway * 0.074 -
      0.043 * a.foot,
    1.38 +
      rider.height +
      0.04 * a.foot +
      0.045 * a.brace +
      0.32 * rise -
      0.172 * low +
      breath -
      0.09 * recoil +
      0.052 * extension -
      0.036 * shift,
    -0.035 -
      (b.model === 1 ? 0.069 : b.model === 2 ? 0.06 : 0) -
      0.106 * low +
      0.115 * recoil +
      0.061 * a.foot +
      0.042 * wind +
      0.044 * a.brace +
      0.033 * shift,
  )
  const neck = shoulders.clone().add(new V(0, 0.01, -0.071).applyAxisAngle(up, twist))
  const head = neck
    .clone()
    .add(
      new V(
        b.hurtSide * whiplash * 0.149 - inside * 0.131,
        0.354,
        -0.035 -
          (b.model === 1 ? 0.069 : b.model === 2 ? 0.06 : 0) -
          0.052 * shift +
          0.054 * recoil,
      ).setLength(0.37),
    )
  const look =
    -b.hurtSide * whiplash * 0.74 -
    a.glance * (1 - extension) +
    a.sway * 0.19 -
    b.side * wind * 0.46 -
    a.look -
    b.side * extension * 0.67 +
    0.13 * a.foot * sin(time * 0.97) -
    0.82 * a.back
  function limb(k: number) {
    const start = shoulders
      .clone()
      .add(new V(k * rider.shoulders, -0.025, 0).applyAxisAngle(up, twist))
    const [gripX, gripY, gripZ] = machines[b.model].grip
    const hand = new V(k * gripX, 0, gripZ + 0.43)
      .applyAxisAngle(up, -b.fork)
      .add(new V(0, gripY, -0.43))
    // Both wrists converge in front of the torso on a side change.
    if (k === side && a.carry > 0) {
      const grip = start.clone().add(new V(k * 0.329, 0.095 + 0.038 * a.brace, -0.235))
      hand.lerp(grip, a.carry * (0.36 + 0.64 * unit(abs(b.v) / 14)))
    }
    if (k === b.side && !b.kick) {
      hand.lerp(start.clone().add(new V(k * 0.105, 0.159, -0.14)), wind)
      const direction = b.aim ? b.aim.clone().sub(start) : new V(k, 0.12, -0.1)
      hand.lerp(start.clone().add(direction.setLength(0.59)), extension)
      if (move) {
        hand.y += rise
        hand.z += move.depth(phase) * weightLeft
      }
    }
    if (k === b.guardSide)
      hand.lerp(
        neck.clone().add(new V(k * 0.205, 0.2 + 0.054 * shield, -0.118 - 0.06 * shield)),
        a.guard,
      )
    hand.lerp(
      start.clone().add(new V(k * 0.4, 0.012, -0.109)),
      recoil * (b.hurtSide === k ? 0.9 : 0.24),
    )
    if (k < 0) hand.lerp(start.clone().add(new V(-0.16, 0.52, 0.084)), victory)
    if (pass > 0) hand.lerp(shoulders.clone().add(new V(0, 0.034, -0.355)), pass)
    hand.sub(start).clampLength(0.1, 0.59).add(start)
    const thigh = hips.clone().add(new V(k * 0.13, 0, -k * inside * 0.028))
    const foot = new V(k * 0.306, 0.452, 0.258)
    const angle = (stride + (k < 0 ? 0.5 : 0)) * 2 * PI
    const step = a.back * max(0, sin(angle))
    const ground = new V(
      k * 0.393,
      0.122 + 0.115 * step,
      0.325 + 0.178 * a.back * cos(angle) + 0.077 * (1 - a.foot),
    )
    foot.lerp(ground, max(k < 0 ? a.foot : a.back, mount * 0.76))
    if (k === b.side && b.kick) {
      foot.lerp(thigh.clone().add(new V(k * 0.32, -0.13, -0.22)), chamber(phase))
      const direction = b.aim ? b.aim.clone().sub(thigh) : new V(k, 0.03, -0.14)
      foot.lerp(thigh.clone().add(direction.setLength(0.845)), extension)
    }
    // Boot clearance is measured vertically in world space while the chassis leans.
    foot.y = max(foot.y, (0.108 - foot.x * sin(b.tilt)) / max(0.45, cos(b.tilt)))
    foot.sub(thigh).clampLength(0.1, 0.848).add(thigh)
    const armPole = new V(
      k * (0.71 + 0.36 * low + 0.24 * wind),
      -0.73 + 0.69 * wind + 0.41 * a.guard,
      0.56,
    )
    const kneePole = new V(
      k * (0.4 + max(0, k * inside) * 1.17),
      -0.1 + (b.kick && k === b.side ? chamber(phase) * 0.92 : 0),
      -1,
    )
    const holding = k === side && !!equipped
    const gripAxis = new V(-k, 0, 0)
    if (holding) {
      // Continuous orientation through the transfer. No Euler wrapping
      // or sign flip as the forearm passes through vertical.
      const roll = (0.53 + (move ? move.roll(phase) * weightLeft : 0)) * (1 - pass)
      gripAxis.set(k * sin(roll), cos(roll), 0.14 + turn).normalize()
    }
    return { start, hand, armPole, thigh, foot, kneePole, gripAxis, holding }
  }
  return { hips, shoulders, neck, head, look, twist, extension, limb, side }
}
// Analytic two-link IK with an explicit bend plane and a singularity fallback.
export function bend(a: V, b: V, r: number, t: number, pole: V) {
  const dir = b.clone().sub(a)
  const d = max(1e-6, dir.length())
  dir.normalize()
  const u = (d * d + r * r - t * t) / (2 * d)
  pole.projectOnPlane(dir)
  if (pole.lengthSq() < 1e-9) pole.set(0, 1, 0).projectOnPlane(dir)
  return a
    .clone()
    .addScaledVector(dir, u)
    .addScaledVector(pole.normalize(), Math.sqrt(max(0, r * r - u * u)))
}
