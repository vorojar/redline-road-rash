import { at } from './road'
import { LENGTH, type Sprint } from './race'
import { RECOVERY } from './tumble'
import type { Inputs } from './input'
const el = (id: string) => document.getElementById(id)!
const map = el('map') as HTMLCanvasElement
const g = map.getContext('2d')!
const coords = Array.from({ length: LENGTH + 1 }, (_, s) => {
  const p = at(s)
  return [23 - p.z * 1.82, 140 - p.x * 1.82]
})
const route = new Path2D()
for (const [x, y] of coords) route.lineTo(x, y)
const bar = (name: string, value: number) => (el(name).style.transform = 'scaleX(' + value + ')')
function drawMap(r: Sprint) {
  g.clearRect(0, 0, map.width, map.height)
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.lineWidth = 16
  g.strokeStyle = '#100f17aa'
  g.stroke(route)
  g.lineWidth = 7
  g.strokeStyle = '#fffef1cc'
  g.stroke(route)
  for (const b of [...r.pack, r.you]) {
    const [x, y] = coords[Math.max(0, Math.min(LENGTH, Math.round(b.s)))]
    const player = b === r.you
    g.beginPath()
    g.arc(x, y, player ? 13 : 8, 0, Math.PI * 2)
    g.fillStyle = player ? '#ffc134' : b.fall ? '#ff4e2c' : '#ffffff'
    g.fill()
    g.lineWidth = 4
    g.strokeStyle = '#1a1718'
    g.stroke()
  }
  const [x, y] = coords[LENGTH]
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
  drawMap(r)
  const racing = r.phase === 'run' && r.time > 0.5 && !p.fall
  turn.hidden = !b || !racing
  if (b && racing) {
    turn.classList.toggle('warning', b.slow)
    turn.classList.toggle('left', b.turn.angle < 0)
    const speed = Math.round(b.limit * 3.6)
    const key = inputs.touch || inputs.gamepad ? '' : b.turn.angle > 0 ? 'D  ' : 'A  '
    const brakeKey = inputs.touch ? '' : inputs.gamepad ? 'LT  ' : 'S  '
    const guide = b.slow
      ? brakeKey + '刹车'
      : b.distance > 0
        ? Math.ceil(b.distance) + ' M'
        : key + (b.turn.angle > 0 ? '右转' : '左转')
    turnText.textContent = guide + '  /  ' + speed + ' km/h'
  }
  el('hp').textContent = String(p.balance)
  el('state').classList.toggle('defend', p.guard > 0)
  el('state').classList.toggle('weak', p.balance <= 40)
  el('gear').textContent = String(1 + Math.min(4, Math.floor(p.v / 11)))
  bar('reserve', p.stamina)
  bar('balance', p.balance * 0.01)
  recover.hidden = !p.fall
  if (p.fall) {
    const remain = RECOVERY - p.fall.age
    recover.querySelector('b')!.textContent = '重返赛道  ' + remain.toFixed(1) + ' s'
    el('damage').style.opacity = String(Math.max(r.flash, Math.min(1, (0.28 - remain) * 5)))
  }
  el('remount').style.opacity = String(
    p.fall ? Math.max(0, 1 - (RECOVERY - p.fall.age) * 6) : Math.max(0, 1 - (1.1 - p.invulnerable) * 5),
  )
  const threat = r.threat
  const target = threat ?? r.nearest
  const guard = inputs.gamepad ? 'LB' : 'K'
  const strike = inputs.touch ? '攻击' : inputs.gamepad ? 'A' : '空格'
  const fight = el('fight')
  const hint = threat ? guard + ' 格挡' : p.counter > 0 ? strike + ' 反击' : strike + ' 攻击'
  const left = target && target.x < p.x
  fight.classList.toggle('left', !!left)
  fight.classList.toggle('danger', !!threat)
  fight.textContent =
    racing && target && (threat ? p.guardLock <= 0 : p.cool <= 0) && !p.guard && p.hit <= 0
      ? left
        ? '◀  ' + hint
        : hint + '  ▶'
      : ''
  el('touch').classList.toggle('inReach', !!target && p.cool <= 0 && racing)
  el('touch').classList.toggle('danger', !!threat && p.guardLock <= 0)
  el('touch').classList.toggle('slow', !!b?.slow && racing)
  el('touch').classList.toggle('exhausted', p.guardLock > 0.21)
}
