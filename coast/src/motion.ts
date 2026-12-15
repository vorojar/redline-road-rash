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
// Contact is 224 ms after release from the wind-up. Each track returns
// to neutral independently so the body follows the fist on the way out.
const cock = clip([-0.46, 0], [-0.15, 0.56], [0, 0.64], [0.081, 1], [0.193, 0])
const jab = clip([0.071, 0], [0.14, 0.25], [0.224, 1], [0.258, 0.97], [0.38, 0.26], [0.5, 0])
const torso = clip([-0.45, 0], [0.058, -0.43], [0.215, 0.94], [0.282, 1], [0.405, -0.08], [0.5, 0])
const stagger = clip([0, 0], [0.22, 0.2], [0.37, 0.96], [0.44, 1], [0.5, 0])
const plant = clip([0, 1], [1.4, 0.97], [3.5, 0.46], [6.6, 0])
const crouch = clip([0, 0], [7, 0.22], [20, 0.51], [35, 0.94], [48, 1])
const remount = clip([0, 0.84], [0.15, 1], [0.41, 0.05], [0.55, -0.1], [0.76, 0])
const change = clip([0, 0], [0.055, 1], [0.12, 0.48], [0.23, 0])
export const stance = () => ({
  foot: 1,
  brace: 0,
  guard: 0,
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
  const gear = Math.floor(max(0, b.v) / 11)
  if (gear > a.gear) a.shift = 0
  a.gear = gear
  a.shift += dt
  a.step = (a.step + min(2.4, max(0, -b.v) * 1.24) * dt) % 1
  a.back = blend(a.back, b.v < -0.08 ? 1 : 0, 11)
  a.foot = blend(a.foot, plant(b.v), b.v > 2 ? 11 : 21)
  a.brace = blend(a.brace, b.braking ? unit(b.v / 6) : 0, 15)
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
    extension = jab(phase),
    rotation = torso(phase)
  const recoil = stagger(b.hit),
    mount = remount(1.1 - b.invulnerable),
    shift = change(a.shift)
  const breath = sin(time * 2.8) * 0.009 * (1 - 0.76 * a.crouch)
  const victory = winning ? unit(time * 2) : 0
  const inside = a.hang,
    low = a.crouch - 0.36 * victory
  const stride = a.step
  const move = a.back * sin(stride * PI * 2)
  const hips = new V(
    inside * 0.145 - 0.05 * a.foot * (1 - a.back) + move * 0.026,
    0.937 - 0.025 * a.foot + 0.065 * mount + 0.013 * abs(move),
    0.286 + low * 0.058 - 0.048 * a.brace + 0.03 * mount,
  )
  const twist =
    b.side * rotation * 0.66 +
    b.hurtSide * 0.32 * recoil +
    b.guardSide * 0.33 * a.guard -
    0.13 * inside -
    0.35 * a.back
  const shoulders = new V(
    inside * 0.228 + b.side * 0.158 * rotation + b.hurtSide * 0.166 * recoil - 0.043 * a.foot,
    1.38 +
      0.04 * a.foot +
      0.045 * a.brace -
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
    .add(new V(-inside * 0.131, 0.354, -0.035 - 0.052 * shift + 0.054 * recoil).setLength(0.37))
  const look = -a.look - b.side * extension * 0.67 + 0.13 * a.foot * sin(time * 0.97) - 0.82 * a.back
  function limb(k: number) {
    const start = shoulders.clone().add(new V(k * 0.206, -0.025, 0).applyAxisAngle(up, twist))
    const hand = new V(k * 0.308, 0, 0.122).applyAxisAngle(up, -b.fork).add(new V(0, 1.256, -0.43))
    if (k === b.side && !b.kick) {
      hand.lerp(start.clone().add(new V(k * 0.185, 0.092, -0.17)), wind)
      hand.lerp(start.clone().add(new V(k * 0.582, 0.073, -0.06)), extension)
    }
    if (k === b.guardSide) hand.lerp(neck.clone().add(new V(k * 0.143, 0.167, -0.153)), a.guard)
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
      foot.lerp(thigh.clone().add(new V(k * 0.27, -0.22, -0.27)), wind)
      foot.lerp(thigh.clone().add(new V(k * 0.831, 0.035, -0.11)), extension)
    }
    // Boot clearance is measured vertically in world space while the chassis leans.
    foot.y = max(foot.y, (0.108 - foot.x * sin(b.tilt)) / max(0.45, cos(b.tilt)))
    foot.sub(thigh).clampLength(0.1, 0.848).add(thigh)
    const armPole = new V(k * (0.71 + 0.36 * low + 0.24 * wind), -0.73 + 0.41 * a.guard, 0.56)
    const kneePole = new V(k * (0.4 + max(0, k * inside) * 1.17), -0.1, -1)
    return { start, hand, armPole, thigh, foot, kneePole }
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
