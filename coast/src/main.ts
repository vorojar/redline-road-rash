import { compact as low, webGL } from './profile'
import { retryURL } from './boot'
import { Assets } from './assets'
import { loadPhysics } from './physics'
import { Studio, showroom, selectors } from './studio'
import { setupGuide } from './gear-ui'
import { roadGear } from './gear-view'
import * as T from 'three/webgpu'
import { pass, screenUV, uniform, vec2, vec4, smoothstep, float } from 'three/tsl'
import { Sprint, clamp, damp, LENGTH, STEP } from './race'
import { at, wrap, heading, grade } from './road'
import { gauges } from './hud'
import { garage } from './garage'
import { scenery } from './scenery'
import { Inputs } from './input'
import { resultFor, type Cup } from './results'
import { podium } from './podium'
import { Sound } from './audio'
import { flock, impacts, trails, skidMarks } from './effects'

const $ = (id: string) => document.getElementById(id)!
const text = (id: string, s: string) => {
  if ($(id).textContent !== s) $(id).textContent = s
}
const params = new URLSearchParams(location.search)
const distanceLabel = (LENGTH / 1000).toFixed(1) + ' KM'
for (const node of document.querySelectorAll('[data-length]')) node.textContent = distanceLabel
const practice = params.has('test')

const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches
const assisted = !params.has('manual')
document.body.classList.toggle('assisted', assisted)
if (assisted) {
  document.querySelector('.touchTip')!.textContent =
    'Hold GAS to accelerate · Tap the fist to attack'
  $('padKeys').textContent =
    'RT Throttle · A Attack · LB Block · LS Change lanes · RB Boost · LT Brake · Start to pause'
  document.querySelector('.route')!.lastChild!.textContent = 'Assisted'
}
const guide = setupGuide()
const audio = new Sound()
let race = new Sprint(assisted),
  peak = 0
const studio = new Studio()
function fit() {
  race.dress(showroom.pilot, showroom.model)
}
selectors(fit)
fit()
let ready = false,
  queued = false,
  stopped = false
const bikeButtons = document.querySelectorAll<HTMLButtonElement>('#model button')
const startLabel = $('start').querySelector('span')!
for (const b of bikeButtons) b.disabled = true
const recordKey = assisted ? 'redline.coast3600.auto.v2' : 'redline.coast3600.manual.v2'
let record = Infinity
if (!practice)
  try {
    const n = Number(localStorage.getItem(recordKey))
    if (n > 0) record = n
  } catch {
    /* storage disabled, keep the session time */
  }
function start() {
  if (guide.open || stopped || innerHeight > innerWidth || document.hidden) return
  if (!ready) {
    if (document.body.dataset.phase === 'grid') {
      audio.unlock()
      queued = true
      startLabel.textContent = 'Preparing race…'
    }
    return
  }
  audio.unlock()
  studio.clear()
  race.start()
  peak = 0
  inputs.clear()
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
}
function suspend() {
  if (queued) {
    queued = false
    startLabel.textContent = 'Start Race'
  }
  race.pause()
  inputs.clear()
  audio.update(race, false)
}
function pause() {
  if (studio.open) {
    studio.close()
    inputs.clear()
    return
  }
  if (guide.open) return
  if (race.phase === 'pause' && innerWidth >= innerHeight) {
    race.resume()
    inputs.clear()
    audio.unlock()
  } else suspend()
}
function action() {
  if (studio.open) {
    pause()
    return
  }
  if (['grid', 'finish'].includes(race.phase)) start()
  else pause()
}
const inputs = new Inputs(action, pause, low)
for (const id of ['start', 'again', 'restart']) $(id).onclick = start
$('resume').onclick = $('pause').onclick = pause
document.querySelectorAll('[data-back]').forEach((el) =>
  el.addEventListener('click', () => {
    race.dispose()
    race = new Sprint(assisted)
    studio.clear()
    fit()
    inputs.clear()
  }),
)
$('sound').onclick = () => {
  audio.toggle()
  $('sound')
    .querySelector('use')!
    .setAttribute('href', audio.enabled ? '#audio' : '#off')
  $('sound').setAttribute('aria-label', audio.enabled ? 'Mute sound' : 'Unmute sound')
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
    delete document.body.dataset.cup
    for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-replay]'))
      btn.disabled = studio.tape.frames.length < 2
    if (r.phase === 'grid')
      text('record', Number.isFinite(record) ? 'Personal best  ' + record.toFixed(3) + ' s' : '')
    if (r.phase === 'finish') {
      const result = resultFor(r.place)
      if (result.cup) document.body.dataset.cup = result.cup
      text('finishLabel', result.label)
      text('result', result.title)
      text('finalTime', r.time.toFixed(3) + ' s')
      text('peak', Math.round(peak * 3.6) + ' km/h')
      text('hits', String(r.hits))
      text('report', `Blocks ${r.blocks}   ·   KOs ${r.knockouts}   ·   Crashes ${r.falls}`)
      text('haul', `Gear pickups ${r.gear.collected}   ·   Steals ${r.gear.steals}`)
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
  text('speed', String(Math.round(Math.abs(p.v) * 3.6)))
  text('pos', String(r.place))
  text('time', r.time.toFixed(3))
  text('left', Math.max(0, Math.ceil(LENGTH - p.s)) + ' M')
  $('fuel').style.transform = 'scaleX(' + r.fuel + ')'
  $('routeFill').style.transform = 'scaleX(' + clamp(p.s / LENGTH, 0, 1) + ')'
  text(
    'cue',
    r.phase === 'count'
      ? String(Math.ceil(r.count / 0.75))
      : r.time > 0 && r.time < 0.54
        ? 'GO!'
        : '',
  )
  text(
    'toast',
    p.fall
      ? ''
      : r.noteLife > 0
        ? r.note
        : p.v === 0 && r.phase === 'run'
          ? inputs.touch
            ? 'Hold GAS to accelerate'
            : inputs.gamepad
              ? 'Hold RT to accelerate'
              : 'Hold W or ↑ to accelerate'
          : '',
  )
  gauges(r, inputs)
}
function problem(e: unknown) {
  stopped = true
  suspend()
  document.body.classList.remove('replaying')
  console.error(e)
  document.body.dataset.phase = 'loading'
  text('loadText', 'Loading failed. Tap to retry · ' + (e instanceof Error ? e.message : String(e)))
  $('retry').hidden = false
  $('load').onclick = () => location.reload()
}
async function init() {
  const renderer = new T.WebGPURenderer({
    canvas: $('track') as HTMLCanvasElement,
    antialias: !low,
    forceWebGL: webGL,
    powerPreference: 'high-performance',
  })
  // A Vulkan device can be lost AFTER init when Chrome imports the first
  // texture. Watch it for the lifetime of the renderer, not just at startup.
  const failGraphics = (error: unknown) => {
    if (stopped) return
    const url = retryURL(location.href)
    if (webGL || !url) {
      problem(error)
      return
    }
    stopped = true
    suspend()
    document.body.dataset.phase = 'loading'
    text('loadText', 'Switching to WebGL 2…')
    location.replace(url)
  }
  const onLoss = renderer.onDeviceLost.bind(renderer)
  renderer.onDeviceLost = (info) => {
    onLoss(info)
    failGraphics(new Error('Graphics device lost'))
  }
  const timeout = window.setTimeout(
    () => failGraphics(new Error('Graphics timed out')),
    webGL ? 14000 : 6000,
  )
  const assets = new Assets(low, (completed, total) => {
    if (!stopped && document.body.dataset.phase === 'loading') {
      text('loadText', 'Loading garage · ' + completed + ' / ' + total)
      $('progress').style.width = (completed / total) * 100 + '%'
    }
  })
  text('loadText', 'Starting graphics')
  try {
    await renderer.init()
  } catch (error) {
    failGraphics(error)
    return
  } finally {
    window.clearTimeout(timeout)
  }
  if (stopped) return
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
        Math.sqrt((low ? 680000 : 2300000) / (innerWidth * innerHeight)),
      ),
    )
    renderer.setSize(innerWidth, innerHeight, false)
  }
  resize()
  window.addEventListener('resize', resize)
  text('loadText', 'Loading garage')
  const [world, { draw: actors, prepare }] = await Promise.all([
    scenery(scene, low, assets),
    garage(scene, reduced, assets, low),
    document.fonts.load('italic 800 40px "Barlow Condensed"'),
  ])
  if (stopped) return
  text('loadText', 'Warming up engines')
  const pickups = roadGear(scene, reduced)
  const tracks = skidMarks(scene)
  const spray = trails(scene, low),
    sparks = impacts(scene),
    gulls = flock(scene)
  const pipeline = low ? null : new T.RenderPipeline(renderer)
  const flow = uniform(0)
  if (pipeline) {
    const render = pass(scene, camera)
    const screen = render.getTextureNode()
    const radial = screenUV.sub(vec2(0.5, 0.455))
    const ring = smoothstep(0.12, 0.65, radial.length())
    let color = screen.rgb
    const samples = 6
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
  }
  function present() {
    if (pipeline) pipeline.render()
    else renderer.render(scene, camera)
  }
  let last = performance.now(),
    lag = 0,
    frames = 0,
    period = 0
  const eye = new T.Vector3(),
    target = new T.Vector3()
  let crashView = 0,
    viewYaw = 0,
    boost = 0,
    fightFocus = 0
  const ceremonies = new Map<Cup, ReturnType<typeof podium>>()
  function draw(h: number) {
    if (studio.open) {
      const v = studio.read(h)
      actors(v)
      pickups(v)
      sparks(v)
      spray(v)
      tracks(v)
      gulls(v.clock)
      studio.frame(v, camera)
      flow.value = 0
      world(v.you.fall?.s ?? v.you.s, camera, v.clock, showroom.weather, v.time)
      present()
      studio.exportFrame()
      return
    }
    if (race.phase === 'finish') {
      const { cup } = resultFor(race.place)
      if (cup) {
        if (!ceremonies.has(cup)) ceremonies.set(cup, podium(cup, low, reduced))
        ceremonies.get(cup)!(renderer, camera.aspect, race.roll)
        return
      }
    }
    const p = race.you,
      s = p.s + race.coast,
      x = p.x,
      t = race.clock
    pickups(race)
    actors(race)
    sparks(race)
    spray(race)
    tracks(race)
    gulls(t)
    const pre = race.phase === 'grid' || race.phase === 'finish'
    const paused = race.phase === 'pause'
    if (paused) h = 0
    boost = damp(boost, race.boosting ? 1 : 0, 8, h)
    if (p.invulnerable > 1.04 || race.time === 0) viewYaw = heading(s)
    else
      viewYaw = wrap(viewYaw + wrap(p.course + p.slip * 0.24 - viewYaw) * (1 - Math.exp(-10 * h)))
    const count = race.phase === 'count' || (paused && race.previous === 'count')
    const glide = pre ? 1 : count && !reduced ? Math.pow(race.count / 2.25, 2) : 0
    const orbit = reduced ? 0 : 0.23 * Math.sin(t * 0.33)
    const side = (race.phase === 'finish' && x < 3.5) || x < -3.3 ? 1 : -1
    const yaw = (race.phase === 'finish' ? side * 0.64 : 0.68) + orbit * 0.28 + showroom.yaw
    const radius = (3.41 + Math.max(0, 1.68 - camera.aspect) * 1.7) * Math.cos(showroom.tilt)
    const gridEye = () =>
      at(
        s - radius * Math.cos(yaw),
        x + radius * Math.sin(yaw),
        1.04 + 3.4 * Math.sin(showroom.tilt),
      )
    if (pre) {
      fightFocus = 0
      eye.copy(gridEye())
      target.copy(at(s + 0.03, x, 0.865))
      camera.fov = 40
      viewYaw = heading(s)
    } else {
      const speed = Math.abs(p.v)
      const duel = !reduced && race.nearest && Math.abs(p.steer) < 0.35 ? 1 : 0
      fightFocus = damp(fightFocus, duel, 5, h)
      const distance = 4.73 + speed * 0.013 + boost * 0.21 - fightFocus * 0.29
      const slope = grade(s) * Math.cos(p.yaw)
      const focus = at(s, x, 0.97)
      eye
        .copy(focus)
        .add(
          new T.Vector3(
            -Math.sin(viewYaw) * distance,
            1.02 - fightFocus * 0.125 - distance * slope,
            Math.cos(viewYaw) * distance,
          ),
        )
      target
        .copy(focus)
        .add(new T.Vector3(Math.sin(p.course) * 7, -0.22 + 7 * slope, -Math.cos(p.course) * 7))
      const rival = race.nearest
      if (rival && fightFocus > 0 && !p.fall) {
        const shift = (rival.x - p.x) * fightFocus * 0.29
        const sight = new T.Vector3(Math.cos(viewYaw), 0, Math.sin(viewYaw))
        target.addScaledVector(sight, shift * 1.52)
        eye.addScaledVector(sight, shift * 0.61)
      }
      if (glide > 0) {
        eye.lerp(gridEye(), glide)
        target.lerp(at(s + 0.03, x, 0.865), glide)
      }
      if (!reduced) {
        eye.y += race.shake * 0.074 * Math.sin(t * 112) + speed * 0.00018 * Math.sin(3 * s)
        eye.x += race.shake * 0.079 * Math.cos(t * 87)
      }
      camera.fov = 51 + (reduced ? 0 : speed * 0.226 + boost * 3.5) - glide * 11
      if (p.fall) {
        const f = p.fall,
          pelvis = f.joints[0].pos
        const expand = clamp(f.age * 3.2, 0, 1)
        const span = f.position.distanceTo(pelvis)
        target.copy(f.position).lerp(pelvis, 0.5)
        target.y += 0.57
        const pull = 5.28 + expand * (0.4 + span * 0.67)
        // Swing toward the open road if a storefront would block the
        // normal chase camera. Hold that side until the rider remounts.
        if (f.age < 0.12 && h > 0) crashView = 0
        const offset = new T.Vector3(
          -Math.sin(viewYaw) * pull,
          2.2 + expand * 1.35,
          Math.cos(viewYaw) * pull,
        )
        const up = new T.Vector3(0, 1, 0)
        const cameraPoint = (angle: number) =>
          target.clone().add(offset.clone().applyAxisAngle(up, angle))
        if (race.field.cameraRange(cameraPoint(crashView), target) < pull * 0.64) {
          const side = f.x > 0 ? 1 : -1
          for (const yaw of [side * 0.75, side * 1.45, -side * 0.75, -side * 1.45, Math.PI]) {
            if (race.field.cameraRange(cameraPoint(yaw), target) > pull * 0.93) {
              crashView = yaw
              break
            }
          }
        }
        eye.copy(cameraPoint(crashView))
        focus.copy(target)
        camera.fov = 60
      }
      if (race.time > 0) {
        const range = race.field.cameraRange(eye, focus)
        if (range < eye.distanceTo(focus)) {
          eye.sub(focus).setLength(range).add(focus)
          eye.y += Math.max(0, 3.9 - range) * 0.67
          target.lerp(focus, 0.8)
        }
      }
    }
    camera.position.copy(eye)
    camera.lookAt(target)
    if (!reduced && race.phase === 'run') {
      const age = race.clock - race.impactAt
      const pulse = Math.max(0, 1 - age / 0.21) ** 2 * race.impactSide
      camera.translateX(0.073 * pulse)
      camera.rotateZ(0.015 * pulse)
      camera.fov -= Math.abs(pulse) * 3.35
    }
    camera.filmOffset =
      -35 * 0.18 * 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect * glide
    if (!pre && !reduced && !p.fall) camera.rotateZ(p.tilt * 0.095)
    camera.updateProjectionMatrix()
    flow.value = reduced || pre ? 0 : clamp((p.v - 8) * 0.00075, 0, 0.04) + boost * 0.015
    world(p.fall?.s ?? s, camera, t, showroom.weather, race.time)
    present()
  }
  // Show the chosen rider before loading the solver and the rest of the grid.
  draw(0)
  if (stopped) return
  performance.mark('redline-garage')
  ui()
  async function prepareRace() {
    await new Promise(requestAnimationFrame)
    const stalled = window.setTimeout(() => problem(new Error('Race download timed out')), 45000)
    try {
      await Promise.all([prepare(), loadPhysics()])
    } finally {
      window.clearTimeout(stalled)
    }
    if (stopped) return
    for (const b of bikeButtons) b.disabled = false
    startLabel.textContent = 'Start Race'
    performance.mark('redline-ready')
    ready = true
    if (queued) {
      queued = false
      start()
    }
  }
  void prepareRace().catch(problem)
  function frame(now: number) {
    if (stopped) return
    try {
      update(now)
    } catch (error) {
      problem(error)
    }
  }
  function update(now: number) {
    const dt = Math.max(0, (now - last) / 1000)
    last = now
    const h = Math.min(0.1, dt)
    if (guide.open && inputs.previousBack) guide.close()
    const c = inputs.read()
    document.body.classList.toggle('gamepad', inputs.gamepad && !inputs.touch)
    const freeze = race.phase === 'run' ? Math.min(h, race.hitStop) : 0
    race.hitStop -= freeze
    if (!studio.open) lag += h - freeze
    while (lag >= STEP) {
      const recording = race.phase === 'run'
      race.tick(STEP, c)
      if (recording) studio.tape.record(race)
      lag -= STEP
      peak = Math.max(peak, race.you.v)
      if (race.hitStop > 0 && race.phase === 'run') {
        lag = 0
        break
      }
    }
    audio.update(race, c.gas && !race.you.braking)
    if (stopped) return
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
