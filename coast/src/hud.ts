import { showGear } from './gear-ui'
import { gearInfo } from './gear'
import { sectors, junction } from './layout'
import { at, heading } from './road'
import { LENGTH, type Sprint } from './race'
import { RECOVERY } from './tumble'
import type { Inputs } from './input'
const el = (id: string) => document.getElementById(id)!
const map = el('map') as HTMLCanvasElement
const g = map.getContext('2d')!
const bar = (name: string, value: number) => (el(name).style.transform = 'scaleX(' + value + ')')
function drawMap(r: Sprint) {
  // Show the next 185 m in the rider's direction of travel.
  const station = Math.max(0, r.you.s - 22)
  const base = at(station)
  const angle = heading(r.you.s)
  const project = (x: number, z: number): [number, number] => [
    22 + 1.76 * ((x - base.x) * Math.sin(angle) - (z - base.z) * Math.cos(angle)),
    99 - 1.33 * ((x - base.x) * Math.cos(angle) + (z - base.z) * Math.sin(angle)),
  ]
  const coords = (s: number, x = 0) => {
    const point = at(s, x)
    return project(point.x, point.z)
  }
  const route = new Path2D()
  for (let s = station; s <= Math.min(LENGTH, station + 215); s += 2) route.lineTo(...coords(s))
  g.clearRect(0, 0, map.width, map.height)
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.lineWidth = 16
  g.strokeStyle = '#100f17aa'
  g.stroke(route)
  g.lineWidth = 7
  g.strokeStyle = '#fffef1cc'
  g.stroke(route)
  if (Math.abs(station - junction) < 212) {
    g.beginPath()
    g.moveTo(...coords(junction))
    g.lineTo(...coords(junction, 21))
    g.lineWidth = 4
    g.strokeStyle = '#fbe3ad'
    g.stroke()
  }
  for (const item of r.gear.items) {
    if (item.s < r.you.s || item.s > station + 210) continue
    const [x, y] = coords(item.s, item.x * 4)
    g.fillStyle = gearInfo[item.gear.kind].color
    g.strokeStyle = '#0a0b1b'
    g.lineWidth = 2
    g.fillRect(x - 4, y - 4, 8, 8)
    g.strokeRect(x - 4, y - 4, 8, 8)
  }
  for (const b of [...r.pack, r.you]) {
    const point = b.fall?.position
    const [x, y] = project(point?.x ?? b.worldX, point?.z ?? b.worldZ)
    const player = b === r.you
    g.beginPath()
    if (player && !b.fall) {
      g.save()
      g.translate(x, y)
      g.rotate(angle - b.course - b.slip)
      g.moveTo(17, 0)
      g.lineTo(-11, -12)
      g.lineTo(-6, 0)
      g.lineTo(-11, 12)
      g.closePath()
      g.restore()
    } else g.arc(x, y, 8, 0, Math.PI * 2)
    g.fillStyle = player ? '#ffc134' : b.fall ? '#ff4e2c' : '#ffffff'
    g.fill()
    g.lineWidth = 4
    g.strokeStyle = '#1a1718'
    g.stroke()
  }
  const [x, y] = coords(LENGTH)
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 4; i++) {
      g.fillStyle = (i + j) % 2 ? '#161923' : 'white'
      g.fillRect(x - 6 + i * 6, y - 28 + j * 6, 6, 6)
    }
}
const turn = el('bend'),
  turnText = turn.querySelector('span')!,
  recover = el('recover')
export function gauges(r: Sprint, inputs: Inputs) {
  const b = r.bend,
    p = r.you
  showGear(r)
  drawMap(r)
  const racing = r.phase === 'run' && r.time > 0.5 && !p.fall
  const reverse = p.v < -0.05
  const lost = Math.abs(p.yaw) > 1.64 || p.x > 7 || p.s < -2
  turn.hidden = r.assisted || (!b && !lost) || !racing
  if (b && racing) {
    turn.classList.toggle('warning', b.slow)
    turn.classList.toggle('left', b.turn.angle < 0)
    const speed = Math.round(b.limit * 3.6)
    const key = inputs.touch || inputs.gamepad ? '' : b.turn.angle > 0 ? 'D  ' : 'A  '
    const brakeKey = inputs.touch ? '' : inputs.gamepad ? 'LT  ' : 'S  '
    const guide = b.slow
      ? brakeKey + 'Brake'
      : b.distance > 0
        ? Math.ceil(b.distance) + ' M'
        : key + (b.turn.angle > 0 ? 'Right' : 'Left')
    turnText.textContent = guide + '  /  ' + speed + ' km/h'
  }
  if (!r.assisted && racing && p.slide > 0.32) {
    turn.hidden = false
    turn.classList.toggle('warning', p.unstable > 0.05)
    turnText.textContent = p.unstable > 0.05 ? 'Release drift' : 'Drift'
  }
  if (lost && racing) {
    turn.classList.remove('warning')
    turn.classList.toggle('left', p.yaw > 0)
    turnText.textContent =
      (p.x > 7 && Math.abs(p.s - junction) < 4 ? 'Marina' : 'Return to track') +
      (inputs.touch ? ' · Reset' : inputs.gamepad ? ' · Y Reset' : ' · R Reset')
  }
  el('hp').textContent = String(Math.ceil(p.balance))
  el('state').classList.toggle('defend', p.guard > 0)
  el('state').classList.toggle('weak', p.balance <= 40)
  el('gear').textContent = reverse ? 'R' : p.slide > 0.32 ? 'D' : String(1 + p.posture.gear)
  bar('reserve', p.stamina)
  bar('balance', p.balance * 0.01)
  recover.hidden = !p.fall
  const reset = el('touch').querySelector<HTMLButtonElement>('[data-input="reset"]')!
  reset.disabled = !!p.fall || r.time === 0 || p.invulnerable > 0
  if (p.fall) {
    const remain = RECOVERY - p.fall.age
    recover.querySelector('span')!.textContent = r.crashLabel || 'Crash'
    recover.querySelector('b')!.textContent = 'Back on track in  ' + remain.toFixed(1) + ' s'
    el('damage').style.opacity = String(Math.max(r.flash, Math.min(1, (0.28 - remain) * 5)))
  }
  el('remount').style.opacity = String(
    p.fall
      ? Math.max(0, 1 - (RECOVERY - p.fall.age) * 6)
      : Math.max(0, 1 - (1.1 - p.invulnerable) * 5),
  )
  const threat = r.threat
  const target = threat ?? r.nearest
  const guard = inputs.touch ? '' : inputs.gamepad ? 'LB' : 'K'
  const strike = inputs.touch ? '' : inputs.gamepad ? 'A' : 'SPACE'
  const fight = el('fight')
  const nextKick = r.assisted && r.comboLife > 0 && r.combo % 2 === 1
  const hint = threat
    ? guard + (threat.gear ? ' Block to steal' : ' Block')
    : p.counter > 0
      ? strike + ' Counter'
      : strike + (p.gear ? ' ' + gearInfo[p.gear.kind].action : nextKick ? ' Kick' : ' Attack')
  const combat = el('combat')
  combat.hidden = !r.assisted || !racing
  const stage = sectors.filter(([s]) => p.s >= s).at(-1)
  combat.textContent =
    stage && p.s - stage[0] < 78 && !threat && !r.nearest
      ? stage[1].toUpperCase()
      : r.comboLife > 0 || r.knockouts > 0
        ? `Hits ${r.hits}   ·   KOs ${r.knockouts}`
        : ''
  combat.classList.toggle('hot', r.comboLife > 1.12)
  const left = target && target.x < p.x
  fight.classList.toggle('left', r.hazard ? p.steer < 0 : !!left)
  fight.classList.toggle('danger', !!threat || !!r.hazard)
  fight.textContent =
    racing && r.hazard
      ? r.hazard + ' · Release steering'
      : racing && target && (threat ? p.guardLock <= 0 : p.cool <= 0) && !p.guard && p.hit <= 0
        ? left
          ? '◀  ' + hint
          : hint + '  ▶'
        : ''
  el('touch').classList.toggle('inReach', !!target && p.cool <= 0 && racing)
  el('touch').classList.toggle('danger', !!threat && p.guardLock <= 0)
  el('touch').classList.toggle('slow', !r.assisted && !!b?.slow && racing)
  el('touch').classList.toggle('exhausted', p.guardLock > 0.21)
}
