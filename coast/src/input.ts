import type { Controls } from './race'
export class Inputs {
  keys = new Set<string>()
  fingers = new Map<number, string>()
  touch = false
  gamepad = false
  previousStart = false
  previousBack = false
  action: () => void
  pause: () => void
  constructor(action: () => void, pause: () => void, touch: boolean) {
    this.action = action
    this.pause = pause
    this.touch = touch
    document.body.classList.toggle('touch', this.touch)
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      if (e.code === 'Escape' && !e.repeat) pause()
      if (['INPUT', 'SELECT'].includes((e.target as HTMLElement | null)?.tagName ?? '')) return
      if (e.code === 'Enter' && !e.repeat) {
        if (e.target instanceof HTMLButtonElement) return
        action()
      }
      if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault()
      this.keys.add(e.code)
    })
    window.addEventListener('keyup', (e) => this.keys.delete(e.code))
    window.addEventListener(
      'pointerdown',
      (e) => {
        if (e.pointerType === 'touch') {
          document.body.classList.add('touch')
          this.touch = true
        }
      },
      true,
    )
    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-input]')) {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault()
        btn.setPointerCapture(e.pointerId)
        this.fingers.set(e.pointerId, btn.dataset.input!)
        btn.classList.add('active')
      })
      const release = (e: PointerEvent) => {
        this.fingers.delete(e.pointerId)
        if (!Array.from(this.fingers.values()).includes(btn.dataset.input!))
          btn.classList.remove('active')
      }
      btn.onpointerup = btn.onpointercancel = btn.onlostpointercapture = release
    }
    window.addEventListener('contextmenu', (e) => e.preventDefault())
  }
  clear() {
    this.keys.clear()
    this.fingers.clear()
    document.querySelectorAll('#touch .active').forEach((b) => b.classList.remove('active'))
  }
  read(): Controls {
    const pad = navigator.getGamepads?.().find(Boolean)
    this.gamepad = !!pad
    const pressed = (i: number) => !!pad?.buttons[i]?.pressed
    const start = pressed(9),
      back = pressed(1)
    if (start && !this.previousStart) this.action()
    if (back && !this.previousBack) this.pause()
    this.previousStart = start
    this.previousBack = back
    const axis = pad?.axes[0] || 0
    const held = (name: string, ...codes: string[]) =>
      codes.some((k) => this.keys.has(k)) || Array.from(this.fingers.values()).includes(name)
    const brake = held('brake', 'KeyS', 'ArrowDown') || pressed(6)
    const digital =
      Number(held('right', 'KeyD', 'ArrowRight') || pressed(15)) -
      Number(held('left', 'KeyA', 'ArrowLeft') || pressed(14))
    return {
      steer: digital || (Math.abs(axis) > 0.14 ? axis : 0),
      gas: !brake && (pressed(7) || held('gas', 'KeyW', 'ArrowUp')),
      brake,
      boost: held('boost', 'ShiftLeft', 'ShiftRight') || pressed(5),
      drift: held('drift', 'KeyX') || pressed(2),
      reset: held('reset', 'KeyR') || pressed(3),
      guard: held('guard', 'KeyK', 'KeyE') || pressed(4),
      attack: held('attack', 'Space', 'KeyJ') || pressed(0),
    }
  }
}
