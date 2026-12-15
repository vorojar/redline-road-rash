import { gearInfo, kinds, capacity } from './gear'
import type { Sprint } from './race'

const equipped = document.getElementById('equipped')!
const name = equipped.querySelector('b')!
const perk = equipped.querySelector('small')!
const icon = equipped.querySelector('use')!
const pips = Array.from({ length: capacity }, () => {
  const pip = document.createElement('i')
  document.getElementById('charges')!.append(pip)
  return pip
})
const message = document.getElementById('gearNote')!
export function showGear(r: Sprint) {
  const b = r.you
  const gear = b.gear
  equipped.hidden = !gear
  if (gear) {
    const info = gearInfo[gear.kind]
    if (equipped.dataset.kind !== gear.kind) {
      equipped.dataset.kind = gear.kind
      delete equipped.dataset.remaining
      equipped.style.setProperty('--item', info.color)
      name.textContent = info.name
      perk.textContent = info.perk
      icon.setAttribute('href', '#' + gear.kind)
    }
    if (equipped.dataset.remaining !== String(gear.charges)) {
      equipped.dataset.remaining = String(gear.charges)
      pips.forEach((pip, i) => pip.classList.toggle('full', i < gear.charges))
      equipped.setAttribute(
        'aria-label',
        info.name + ' · ' + gear.charges + ' of ' + capacity + ' charges',
      )
    }
  }
  const age = r.clock - r.gear.messageAt
  const notice = age < 1.12 ? r.gear.message : ''
  if (message.textContent !== notice) {
    message.textContent = notice
    message.style.color = gearInfo[r.gear.messageKind].color
  }
  message.style.opacity = String(Math.min(1, Math.max(0, (1.12 - age) * 4)))
}

export function setupGuide() {
  const guide = document.getElementById('guide') as HTMLDialogElement
  for (const kind of kinds) {
    const info = gearInfo[kind]
    const row = document.createElement('div')
    row.style.setProperty('--item', info.color)
    const badge = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    const symbol = document.createElementNS(badge.namespaceURI, 'use')
    symbol.setAttribute('href', '#' + kind)
    badge.append(symbol)
    const title = document.createElement('b')
    title.textContent = info.name
    const description = document.createElement('span')
    description.textContent = info.action + ' · ' + info.help
    row.append(badge, title, description)
    document.getElementById('guideList')!.append(row)
  }
  document.getElementById('guideButton')!.onclick = () => guide.showModal()
  document.getElementById('closeGuide')!.onclick = () => guide.close()
  guide.addEventListener('click', (event) => {
    if (event.target !== guide) return
    const rect = guide.getBoundingClientRect()
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
      guide.close()
  })
  guide.addEventListener('close', () => document.getElementById('guideButton')!.blur())
  return guide
}
