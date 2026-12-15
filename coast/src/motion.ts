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
// Vary anticipation and recovery, keeping the common contact pose intact.
const coil = clip([-0.46, 0], [0.038, 0.5], [0.114, 1], [0.175, 0], [0.29, 0], [0.373, -0.65], [0.5, 0])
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
  const blend = (v: number, target: number, speed: number) => v + (target - v) * (1 - exp(-speed * dt))
  const gear = gearFor(max(0, b.v), a.gear)
  if (gear > a.gear) a.shift = 0
  a.gear = gear
  a.shift += dt
  a.step = (a.step + min(2.4, max(0, -b.v) * 1.24) * dt) % 1
  a.back = blend(a.back, b.v < -0.08 ? 1 : 0, 11)
  a.foot = blend(a.foot, plant(b.v), b.v > 2 ? 11 : 21)
  a.brace = blend(a.brace, b.braking ? unit(b.v / 6) : 0, 15)
  a.carry = blend(a.carry, b.gear ? 1 : 0, 21)
  a.guard = blend(a.guard, b.guard > 0 ? 1 : 0, b.hit ? 32 : 24)
  a.hang = blend(a.hang, (-b.tilt * 0.83 + b.steer * 0.23) * unit(abs(b.v) / 8), 9)
  a.crouch = blend(a.crouch, unit(crouch(b.v) - b.pitch * 2.5 - 0.23 * a.guard), 7)
  a.look = blend(a.look, b.steer * 0.42 + a.hang * 0.33 + b.slip * 0.65, 13)
}

const up = new V(0, 1, 0)
export function pose(b: Bike, time: number, winning: boolean) {
  const a = b.posture,
    phase = 0.5 - b.swing
  const wind = b.swing > 0 ? cock(phase) : 0,
    extension = b.kick ? heel(phase) : jab(phase),
    transfer = weight(phase),
    rotation = torso(phase)
  const flair = b.swing > 0 ? coil(phase) : 0
  const spring = b.swingGear?.kind === 'wood' ? flair : 0
  const snapBack = b.swingGear?.kind === 'chain' ? flair : 0
  const shield = b.gear?.kind === 'iron' ? a.guard : 0
  const recoil = stagger(b.hit),
    whiplash = snap(b.hit) * (b.zone === 'head' ? 1.3 : b.zone === 'lower' ? 0.48 : 1),
    mount = remount(1.1 - b.invulnerable),
    shift = change(a.shift)
  const breath = sin(time * 2.8) * 0.009 * (1 - 0.76 * a.crouch)
  const victory = winning ? unit(time * 2) : 0
  const inside = a.hang,
    low = a.crouch - 0.36 * victory
  const stride = a.step
  const move = a.back * sin(stride * PI * 2)
  const hips = new V(
    b.side * transfer * (b.kick ? 0.137 : 0.079) +
      b.hurtSide * recoil * (b.zone === 'lower' ? 0.103 : 0.034) +
      inside * 0.145 -
      0.05 * a.foot * (1 - a.back) +
      move * 0.026,
    0.937 + 0.033 * transfer - 0.025 * a.foot + 0.065 * mount + 0.013 * abs(move),
    0.286 + low * 0.058 - 0.048 * a.brace + 0.03 * mount,
  )
  const twist =
    b.side * rotation * (b.kick ? -0.39 : 0.37) +
    b.hurtSide * (b.zone === 'lower' ? -0.32 : 0.51) * recoil +
    b.guardSide * (0.33 * a.guard + 0.1 * shield) +
    b.side * (0.17 * snapBack - 0.11 * spring) -
    0.13 * inside -
    0.35 * a.back
  const shoulders = new V(
    inside * 0.228 +
      b.side * (b.kick ? -0.1 : 0.268) * rotation +
      b.hurtSide * 0.205 * recoil -
      0.043 * a.foot,
    1.38 +
      0.04 * a.foot +
      0.045 * a.brace +
      0.059 * spring -
      0.046 * snapBack -
      0.172 * low +
      breath -
      0.09 * recoil +
      0.052 * extension -
      0.036 * shift,
    -0.035 -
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
        -0.035 - 0.052 * shift + 0.054 * recoil,
      ).setLength(0.37),
    )
  const look =
    -b.hurtSide * whiplash * 0.74 -
    b.side * wind * 0.46 -
    a.look -
    b.side * extension * 0.67 +
    0.13 * a.foot * sin(time * 0.97) -
    0.82 * a.back
  function limb(k: number) {
    const start = shoulders.clone().add(new V(k * 0.206, -0.025, 0).applyAxisAngle(up, twist))
    const hand = new V(k * 0.308, 0, 0.122).applyAxisAngle(up, -b.fork).add(new V(0, 1.256, -0.43))
    // Carry with the right glove. The other glove stays on its original
    // target. Blend in and out of the pose on collection or depletion.
    if (k === 1 && a.carry > 0) {
      const grip = start.clone().add(new V(0.329, 0.095 + 0.038 * a.brace, -0.235))
      hand.lerp(grip, a.carry * (0.36 + 0.64 * unit(abs(b.v) / 14)))
    }
    if (k === b.side && !b.kick) {
      hand.lerp(start.clone().add(new V(k * 0.105, 0.159, -0.14)), wind)
      hand.y += 0.082 * spring - 0.08 * snapBack
      hand.z += 0.145 * snapBack
      const direction = b.aim ? b.aim.clone().sub(start) : new V(k, 0.12, -0.1)
      hand.lerp(start.clone().add(direction.setLength(0.59)), extension)
    }
    if (k === b.guardSide)
      hand.lerp(
        neck.clone().add(new V(k * 0.205, 0.2 + 0.054 * shield, -0.118 - 0.06 * shield)),
        a.guard,
      )
    hand.lerp(start.clone().add(new V(k * 0.4, 0.012, -0.109)), recoil * 0.79)
    if (k < 0) hand.lerp(start.clone().add(new V(-0.16, 0.52, 0.084)), victory)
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
      foot.y += 0.11 * spring + 0.065 * snapBack
      foot.z += 0.18 * snapBack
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
    const holding = k === 1 && !!b.gear
    const gripAxis = new V(-k, 0, 0)
    if (holding) {
      const elbow = bend(start, hand, 0.312, 0.281, armPole)
      const arm = hand.clone().sub(elbow).normalize()
      gripAxis.set(0.58, 1, 0.14).projectOnPlane(arm)
      if (gripAxis.lengthSq() < 0.01) gripAxis.set(0, 0, 1).projectOnPlane(arm)
      gripAxis.normalize()
    }
    return { start, hand, armPole, thigh, foot, kneePole, gripAxis, holding }
  }
  return { hips, shoulders, neck, head, look, twist, extension, limb }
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
