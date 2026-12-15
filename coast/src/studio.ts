import * as T from 'three/webgpu'
import { at, grade } from './road'
import { clamp } from './race'
import { Tape, type RaceView } from './tape'
import { pilots, machines, climates } from './lineup'

const get = (id: string) => document.getElementById(id)!
const slider = (id: string) => get(id) as HTMLInputElement
const canvas = get('track') as HTMLCanvasElement
export const showroom = { pilot: 0, model: 0, weather: 0, yaw: 0, tilt: 0 }
export function selectors(update: () => void) {
  const setup = (key: 'pilot' | 'model' | 'weather', values: string[]) => {
    const host = get(key)
    const value = host.querySelector('output')!
    const render = () => {
      value.textContent = values[showroom[key]]
      if (key === 'model') get('spec').textContent = machines[showroom.model].style
    }
    host.querySelectorAll('button').forEach(
      (btn, i) =>
        (btn.onclick = () => {
          showroom[key] = (showroom[key] + (i === 0 ? -1 : 1) + values.length) % values.length
          render()
          update()
        }),
    )
    render()
  }
  setup(
    'pilot',
    pilots.map((p) => p.name),
  )
  setup(
    'model',
    machines.map((m) => m.name),
  )
  setup('weather', climates)
}

export class Studio {
  tape = new Tape()
  open = false
  playing = false
  private time = 0
  private yaw = 0
  private tilt = 0
  private photo = false
  constructor() {
    const play = get('play')
    get('closeReplay').onclick = () => this.close()
    play.onclick = () => {
      if (this.time >= this.tape.to) this.time = this.tape.from
      this.playing = !this.playing
    }
    slider('timeline').oninput = () => {
      this.playing = false
      this.time = +slider('timeline').value
    }
    get('lastClash').onclick = () => this.last()
    get('resetShot').onclick = () => this.resetView()
    get('savePhoto').onclick = () => {
      this.playing = false
      this.photo = true
    }
    document.querySelectorAll<HTMLButtonElement>('[data-replay]').forEach(
      (button) =>
        (button.onclick = () => {
          if (this.tape.frames.length < 2) return
          this.open = true
          document.body.classList.add('replaying')
          const bar = slider('timeline')
          bar.min = String(this.tape.from)
          bar.max = String(this.tape.to)
          get('markers').replaceChildren(
            ...this.tape.clashes.map((t) => {
              const tick = document.createElement('i')
              tick.style.left = ((t - this.tape.from) * 100) / (this.tape.to - this.tape.from) + '%'
              return tick
            }),
          )
          ;(get('lastClash') as HTMLButtonElement).disabled = !this.tape.clashes.length
          this.last()
          get('closeReplay').focus({ preventScroll: true })
        }),
    )
    let pointer = -1,
      x = 0,
      y = 0
    canvas.onpointerdown = (e) => {
      if (pointer !== -1) return
      pointer = e.pointerId
      canvas.setPointerCapture(pointer)
      x = e.clientX
      y = e.clientY
    }
    canvas.onpointermove = (e) => {
      if (e.pointerId !== pointer) return
      const dx = ((x - e.clientX) * 6) / innerWidth,
        dy = ((e.clientY - y) * 2) / innerHeight
      if (this.open) {
        this.yaw += dx
        this.tilt = clamp(this.tilt + dy, -0.6, 1.3)
      } else {
        showroom.yaw += dx
        showroom.tilt = clamp(showroom.tilt + dy, -0.18, 0.62)
      }
      x = e.clientX
      y = e.clientY
    }
    canvas.onlostpointercapture = () => {
      pointer = -1
    }
    canvas.onwheel = (e) => {
      if (this.open) slider('zoom').value = String(+slider('zoom').value + e.deltaY * 0.012)
    }
  }
  close() {
    if (this.open && document.activeElement instanceof HTMLElement) document.activeElement.blur()
    this.open = this.playing = this.photo = false
    document.body.classList.remove('replaying')
  }
  clear() {
    this.close()
    this.tape = new Tape()
  }
  private resetView() {
    this.yaw = -0.94
    this.tilt = 0.09
    slider('zoom').value = '4.4'
    slider('lift').value = '0.4'
    slider('fov').value = '43'
    slider('roll').value = '0'
  }
  private last() {
    this.resetView()
    const last = this.tape.clashes.at(-1)
    this.time = Math.max(this.tape.from, last === undefined ? this.tape.to - 5 : last - 0.65)
    ;(get('rate') as HTMLSelectElement).value = last === undefined ? '1' : '0.25'
    this.playing = true
  }
  read(dt: number) {
    const rate = +(get('rate') as HTMLSelectElement).value
    if (this.playing) this.time = Math.min(this.tape.to, this.time + rate * dt)
    if (this.time >= this.tape.to) this.playing = false
    get('play').textContent = this.playing ? 'Pause' : 'Play'
    slider('timeline').value = String(this.time)
    get('stamp').textContent = this.time.toFixed(2) + ' s'
    return this.tape.at(this.time)
  }
  frame(v: RaceView, camera: T.PerspectiveCamera) {
    const b = v.you,
      f = b.fall
    const focus = f ? f.joints[0].pos.clone().lerp(f.position, 0.4) : at(b.s, b.x, 1.03)
    const direction = b.course - this.yaw
    const radius = +slider('zoom').value
    const distance = radius * Math.cos(this.tilt)
    const x = clamp(b.x + Math.sin(this.yaw) * distance, -5.58, 5.58)
    const station = (f?.riderS ?? b.s) - distance * Math.cos(this.yaw)
    const ground = at(station, x, 0.18)
    const eye = focus
      .clone()
      .add(
        new T.Vector3(
          -Math.sin(direction) * distance,
          Math.sin(this.tilt) * radius +
            Number(slider('lift').value) -
            grade(station) * distance * Math.cos(this.yaw),
          Math.cos(direction) * distance,
        ),
      )
    if (Math.abs(x) >= 5.58 && !f) {
      eye.x = ground.x
      eye.z = ground.z
    }
    eye.y = Math.max(ground.y, eye.y)
    camera.position.copy(eye)
    camera.lookAt(focus.add(new T.Vector3(0, -0.055 * radius, 0)))
    camera.rotateZ(+slider('roll').value)
    camera.fov = +slider('fov').value
    camera.filmOffset = 0
    camera.updateProjectionMatrix()
  }
  exportFrame() {
    if (!this.photo) return
    this.photo = false
    const file = document.createElement('a')
    file.download = 'REDLINE-' + this.time.toFixed(2) + '.png'
    // Copy the current swap-chain texture before presenting the next frame.
    const still = document.createElement('canvas')
    still.width = canvas.width
    still.height = canvas.height
    still.getContext('2d')!.drawImage(canvas, 0, 0)
    still.toBlob((blob) => {
      if (!blob) {
        get('savePhoto').textContent = 'Try again'
        return
      }
      file.href = URL.createObjectURL(blob)
      file.click()
      setTimeout(() => URL.revokeObjectURL(file.href), 30000)
    })
  }
}
