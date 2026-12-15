import * as T from 'three/webgpu'
import { pass, screenUV, uniform, vec2, vec4, smoothstep, float } from 'three/tsl'
import { Sprint, clamp, damp, LENGTH, STEP } from './race'
import { at } from './road'
import { gauges } from './hud'
import { garage } from './garage'
import { scenery } from './scenery'
import { Inputs } from './input'
import { Sound } from './audio'
import { flock, impacts, trails } from './effects'

const $ = (id: string) => document.getElementById(id)!
const text = (id: string, s: string) => {
  if ($(id).textContent !== s) $(id).textContent = s
}
const params = new URLSearchParams(location.search)
const practice = params.has('test')
const low = matchMedia('(pointer:coarse)').matches || params.has('touch')
const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches
const audio = new Sound()
let race = new Sprint(),
  peak = 0
let ready = false
const recordKey = 'redline.sunset-sprint.v2'
let record = Infinity
if (!practice)
  try {
    const n = Number(localStorage.getItem(recordKey))
    if (n > 0) record = n
  } catch {
    /* storage disabled, keep the session time */
  }
function start() {
  if (!ready || innerHeight > innerWidth) return
  audio.unlock()
  race.start()
  peak = 0
  inputs.clear()
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
}
function suspend() {
  race.pause()
  inputs.clear()
  audio.update(race, false)
}
function pause() {
  if (race.phase === 'pause' && innerWidth >= innerHeight) {
    race.resume()
    inputs.clear()
    audio.unlock()
  } else suspend()
}
function action() {
  if (['grid', 'finish'].includes(race.phase)) start()
  else pause()
}
const inputs = new Inputs(action, pause, low)
for (const id of ['start', 'again', 'restart']) $(id).onclick = start
$('resume').onclick = $('pause').onclick = pause
document.querySelectorAll('[data-back]').forEach((el) =>
  el.addEventListener('click', () => {
    race = new Sprint()
    inputs.clear()
  }),
)
$('sound').onclick = () => {
  audio.toggle()
  $('sound')
    .querySelector('use')!
    .setAttribute('href', audio.enabled ? '#audio' : '#off')
  $('sound').setAttribute('aria-label', audio.enabled ? '关闭声音' : '开启声音')
}
if (!document.fullscreenEnabled) $('fullscreen').hidden = true
else
  $('fullscreen').onclick = async () => {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  }
window.addEventListener('blur', suspend)
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspend()
})
window.addEventListener('keydown', (e) => {
  if (e.code === 'KeyF') $('stats').hidden = !$('stats').hidden
})
function ui() {
  const r = race,
    p = r.you
  if (document.body.dataset.phase !== r.phase) {
    document.body.dataset.phase = r.phase
    if (r.phase === 'grid')
      text('record', Number.isFinite(record) ? '个人最佳  ' + record.toFixed(3) + ' s' : '')
    if (r.phase === 'finish') {
      text('result', r.place === 1 ? '冲刺冠军' : '第 ' + r.place + ' 名')
      text('finalTime', r.time.toFixed(3) + ' s')
      text('peak', Math.round(peak * 3.6) + ' km/h')
      text('hits', String(r.hits))
      text('report', '格挡 ' + r.blocks + '　 击倒 ' + r.knockouts + '　 摔车 ' + r.falls)
      if (r.time < record) {
        record = r.time
        if (!practice)
          try {
            localStorage.setItem(recordKey, String(record))
          } catch {
            /* Best time remains in memory. */
          }
      }
    }
  }
  $('damage').style.opacity = String(r.flash)
  if (r.phase !== 'count' && r.phase !== 'run') return
  text('speed', String(Math.round(p.v * 3.6)))
  text('pos', String(r.place))
  text('time', r.time.toFixed(3))
  text('left', Math.ceil(LENGTH - p.s) + ' M')
  $('fuel').style.transform = 'scaleX(' + r.fuel + ')'
  $('routeFill').style.transform = 'scaleX(' + p.s / LENGTH + ')'
  text(
    'cue',
    r.phase === 'count' ? String(Math.ceil(r.count / 0.75)) : r.time > 0 && r.time < 0.54 ? 'GO!' : '',
  )
  text(
    'toast',
    p.fall
      ? ''
      : r.noteLife > 0
        ? r.note
        : p.v === 0 && r.phase === 'run' && !inputs.touch
          ? inputs.gamepad
            ? '按住 RT 加速'
            : '按住 W 或 ↑ 加速'
          : '',
  )
  gauges(r, inputs)
}
function problem(e: unknown) {
  console.error(e)
  document.body.dataset.phase = 'loading'
  text('loadText', '载入失败，点击重试 · ' + (e instanceof Error ? e.message : String(e)))
  $('load').onclick = () => location.reload()
}
async function init() {
  const renderer = new T.WebGPURenderer({
    canvas: $('track') as HTMLCanvasElement,
    antialias: !low,
    forceWebGL: params.has('gl'),
    powerPreference: 'high-performance',
  })
  await renderer.init()
  const gpu = (renderer.backend as unknown as { isWebGPUBackend?: boolean }).isWebGPUBackend
  $('track').dataset.backend = gpu ? 'WebGPU' : 'WebGL 2'
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(52, 1, 0.08, 570)
  scene.background = new T.Color(0x41516e)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.04
  const resize = () => {
    if (innerHeight > innerWidth) suspend()
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    renderer.setPixelRatio(
      Math.min(
        low ? 1.25 : 1.5,
        devicePixelRatio,
        Math.sqrt((low ? 960000 : 2300000) / (innerWidth * innerHeight)),
      ),
    )
    renderer.setSize(innerWidth, innerHeight, false)
  }
  resize()
  window.addEventListener('resize', resize)
  await document.fonts.load('italic 800 40px "Barlow Condensed"')
  const [world, actors] = await Promise.all([scenery(scene, low), garage(scene)])
  text('loadText', '正在预热引擎')
  const spray = trails(scene, low),
    sparks = impacts(scene),
    gulls = flock(scene)
  const pipeline = new T.RenderPipeline(renderer)
  const render = pass(scene, camera)
  const screen = render.getTextureNode()
  const flow = uniform(0)
  const radial = screenUV.sub(vec2(0.5, 0.455))
  const ring = smoothstep(0.12, 0.65, radial.length())
  let color = screen.rgb
  const samples = low ? 3 : 6
  for (let i = 1; i < samples; i++) {
    color = color.add(
      screen.sample(
        screenUV.sub(
          radial
            .mul(ring)
            .mul(flow)
            .mul(i / samples),
        ),
      ).rgb,
    )
  }
  pipeline.outputNode = vec4(color.div(samples).mul(float(1).sub(ring.mul(0.18))), 1)
  let last = performance.now(),
    lag = 0,
    frames = 0,
    period = 0
  const eye = new T.Vector3(),
    target = new T.Vector3()
  let follow = 0.65,
    boost = 0
  function draw(h: number) {
    const p = race.you,
      s = p.s + race.coast,
      x = p.x,
      t = race.clock
    actors(race)
    sparks(race)
    spray(race)
    gulls(t)
    const pre = race.phase === 'grid' || race.phase === 'finish'
    const paused = race.phase === 'pause'
    if (paused) h = 0
    boost = damp(boost, race.boosting ? 1 : 0, 8, h)
    follow = p.invulnerable > 1.04 ? x : damp(follow, x, 9, h)
    const count = race.phase === 'count' || (paused && race.previous === 'count')
    const glide = pre ? 1 : count && !reduced ? Math.pow(race.count / 2.25, 2) : 0
    const orbit = reduced ? 0 : 0.23 * Math.sin(t * 0.33)
    const side = (race.phase === 'finish' && x < 3.5) || x < -3.3 ? 1 : -1
    if (pre) {
      eye.copy(at(s - 3.09, x + side * 1.31 + orbit, 0.88))
      target.copy(at(s + 0.03, x, 0.865))
      camera.fov = 42
      follow = x
    } else {
      const pullBox = 4.05 + p.v * 0.013 + boost * 0.18
      eye.copy(
        at(
          s - pullBox + (pullBox - 3.09) * glide,
          follow + (side * 1.31 + orbit) * glide,
          1.7 - 0.82 * glide,
        ),
      )
      target.copy(at(s + 8 - 7.97 * glide, x * (0.85 + 0.15 * glide), 0.76 + 0.105 * glide))
      if (!reduced) {
        eye.y += race.shake * 0.086 * Math.sin(t * 112) + p.v * 0.00021 * Math.sin(3 * s)
        eye.x += race.shake * 0.088 * Math.cos(t * 87)
      }
      camera.fov = 51 + (reduced ? 0 : p.v * 0.226 + boost * 3.5) - glide * 9
    }
    if (!pre) {
      eye.add(at(s, Math.max(-1.3, Math.min(1.3, -p.yaw * 3.6))).sub(at(s)))
      target.add(at(s, p.yaw * 2.1).sub(at(s)))
      if (p.fall) {
        const f = p.fall,
          followS = (f.s + f.riderS) * 0.5,
          followX = (f.x + f.riderX) * 0.5
        const expand = clamp(f.age * 3.4, 0, 1)
        const span = Math.abs(f.x - f.riderX) + Math.abs(f.s - f.riderS) * 0.31
        eye.copy(
          at(
            followS - 4.72 - expand * (1.25 + span * 0.5),
            clamp(followX + f.side * expand * 1.75, -4, 4),
            1.78 + expand * 1.06,
          ),
        )
        target.copy(at(followS + 1.5, followX, 0.72))
        camera.fov = 59
      }
    }
    camera.filmOffset = -35 * 0.18 * 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect * glide
    camera.position.copy(eye)
    camera.lookAt(target)
    if (!pre && !reduced && !p.fall) camera.rotateZ(p.tilt * 0.095)
    camera.updateProjectionMatrix()
    flow.value = reduced || pre ? 0 : clamp((p.v - 8) * 0.00075, 0, 0.04) + boost * 0.015
    world(p.fall?.s ?? s, camera, t)
    pipeline.render()
  }
  // Warm up every rider and vehicle while the loading screen is still opaque.
  race.phase = 'count'
  race.count = 0
  draw(0)
  race = new Sprint()
  draw(0)
  ready = true
  ui()
  function frame(now: number) {
    const dt = Math.max(0, (now - last) / 1000)
    last = now
    const h = Math.min(0.1, dt)
    const c = inputs.read()
    document.body.classList.toggle('gamepad', inputs.gamepad && !inputs.touch)
    lag += h
    while (lag >= STEP) {
      race.tick(STEP, c)
      lag -= STEP
      peak = Math.max(peak, race.you.v)
    }
    audio.update(race, c.gas)
    ui()
    draw(h)
    frames++
    period += dt
    if (period > 0.6) {
      text(
        'stats',
        $('track').dataset.backend +
          ' · ' +
          Math.round(frames / period) +
          ' FPS · ' +
          renderer.domElement.width +
          ' × ' +
          renderer.domElement.height,
      )
      frames = period = 0
    }
    requestAnimationFrame(frame)
  }
  last = performance.now()
  requestAnimationFrame(frame)
}
void init().catch(problem)
