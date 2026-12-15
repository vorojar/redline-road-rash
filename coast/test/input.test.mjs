import test from 'node:test'
import assert from 'node:assert/strict'
import { Inputs } from '../src/input.ts'

class Button extends EventTarget {
  active = new Set()
  classList = { add: (key) => this.active.add(key), remove: (key) => this.active.delete(key) }
  constructor(input) {
    super()
    this.dataset = { input }
  }
  setPointerCapture(id) {
    this.captured = id
  }
  down(pointerId) {
    this.dispatchEvent(Object.assign(new Event('pointerdown', { cancelable: true }), { pointerId }))
    assert.equal(this.captured, pointerId)
  }
}

function setup(touch) {
  const buttons = ['left', 'right', 'brake', 'boost', 'attack', 'guard', 'drift', 'reset', 'gas'].map(
    (n) => new Button(n),
  )
  globalThis.window = new EventTarget()
  globalThis.document = {
    body: { classList: { toggle() {}, add() {} } },
    querySelectorAll: (selector) =>
      selector === '[data-input]' ? buttons : buttons.filter((b) => b.active.has('active')),
  }
  let starts = 0,
    pauses = 0
  const inputs = new Inputs(
    () => starts++,
    () => pauses++,
    touch,
  )
  return { inputs, buttons, actions: () => [starts, pauses] }
}

test('four simultaneous pointers, cancellation, lost capture, pause and brake', () => {
  const {
    inputs,
    buttons: [left, right, brake, boost, attack, , , , gas],
  } = setup(true)
  assert.equal(inputs.read().gas, false)
  gas.down(10)
  left.down(4)
  attack.down(7)
  boost.down(9)
  assert.deepEqual(inputs.read(), {
    steer: -1,
    gas: true,
    attack: true,
    boost: true,
    drift: false,
    reset: false,
    guard: false,
    brake: false,
  })
  attack.onpointercancel({ pointerId: 7 })
  assert.equal(inputs.read().attack, false)
  assert.equal(inputs.read().boost, true)
  left.onlostpointercapture({ pointerId: 4 })
  assert.equal(inputs.read().steer, 0)
  right.down(3)
  brake.down(6)
  assert.equal(inputs.read().gas, false)
  assert.equal(inputs.read().steer, 1)
  brake.onpointerup({ pointerId: 6 })
  assert.equal(inputs.read().gas, true)
  inputs.clear()
  assert.deepEqual(inputs.read(), {
    steer: 0,
    gas: false,
    attack: false,
    boost: false,
    drift: false,
    reset: false,
    guard: false,
    brake: false,
  })
  assert.equal([...right.active, ...boost.active].length, 0)
})

test('releasing one finger on a shared button preserves the second finger', () => {
  const {
    inputs,
    buttons: [left],
  } = setup(true)
  left.down(1)
  left.down(2)
  left.onpointercancel({ pointerId: 2 })
  assert.equal(inputs.read().steer, -1)
  assert.ok(left.active.has('active'))
  left.onpointerup({ pointerId: 1 })
  assert.equal(inputs.read().steer, 0)
  assert.equal(left.active.size, 0)
})

test('standard gamepad axes, triggers and edge-triggered Start/B', (t) => {
  const { inputs, actions } = setup(false)
  const pad = { axes: [0.04], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) }
  Object.defineProperty(navigator, 'getGamepads', { value: () => [null, pad], configurable: true })
  t.after(() => {
    delete navigator.getGamepads
  })
  pad.buttons[9].pressed = true
  inputs.read()
  assert.equal(inputs.read().steer, 0)
  assert.deepEqual(actions(), [1, 0])
  for (const k of [0, 1, 5, 7]) pad.buttons[k].pressed = true
  pad.axes[0] = -0.8
  assert.deepEqual(inputs.read(), {
    steer: -0.8,
    drift: false,
    reset: false,
    guard: false,
    brake: false,
    gas: true,
    attack: true,
    boost: true,
  })
  pad.buttons[4].pressed = true
  assert.equal(inputs.read().guard, true)
  pad.buttons[6].pressed = true
  assert.equal(inputs.read().gas, false)
  assert.deepEqual(actions(), [1, 1])
})
test('touch guard can be cancelled independently of steering and throttle', () => {
  const {
    inputs,
    buttons: [left, , , , , guard, , , gas],
  } = setup(true)
  gas.down(12)
  left.down(22)
  guard.down(34)
  assert.deepEqual(inputs.read(), {
    steer: -1,
    gas: true,
    drift: false,
    reset: false,
    guard: true,
    attack: false,
    boost: false,
    brake: false,
  })
  guard.onpointercancel({ pointerId: 34 })
  assert.equal(inputs.read().guard, false)
  assert.equal(inputs.read().steer, -1)
  assert.equal(guard.active.size, 0)
  assert.equal(inputs.read().gas, true)
  gas.onpointercancel({ pointerId: 12 })
  assert.equal(inputs.read().gas, false)
  assert.equal(inputs.read().steer, -1)
  inputs.clear()
  assert.equal(inputs.read().steer, 0)
})
test('keyboard guard and brake release, and clearing inputs on pause', () => {
  const { inputs } = setup(false)
  const key = (code, type = 'keydown') => window.dispatchEvent(Object.assign(new Event(type), { code }))
  for (const code of ['KeyW', 'KeyD', 'KeyK', 'KeyS']) key(code)
  assert.deepEqual(inputs.read(), {
    steer: 1,
    gas: false,
    drift: false,
    reset: false,
    guard: true,
    attack: false,
    boost: false,
    brake: true,
  })
  key('KeyK', 'keyup')
  key('KeyS', 'keyup')
  assert.equal(inputs.read().gas, true)
  assert.equal(inputs.read().guard, false)
  inputs.clear()
  assert.equal(inputs.read().steer, 0)
  assert.equal(inputs.read().gas, false)
})

test('drift and reset work on keyboard, touch, and standard pad and release on cancel', (t) => {
  const { inputs, buttons } = setup(false)
  inputs.keys.add('KeyX')
  inputs.keys.add('KeyR')
  assert.ok(inputs.read().drift && inputs.read().reset)
  inputs.clear()
  buttons[6].down(10)
  buttons[7].down(11)
  assert.ok(inputs.read().drift && inputs.read().reset)
  buttons[6].onpointercancel({ pointerId: 10 })
  assert.ok(!inputs.read().drift && inputs.read().reset)
  inputs.clear()
  const pad = { axes: [0], buttons: [{}, {}, { pressed: true }, { pressed: true }] }
  Object.defineProperty(navigator, 'getGamepads', { value: () => [pad], configurable: true })
  t.after(() => {
    delete navigator.getGamepads
  })
  assert.ok(inputs.read().drift && inputs.read().reset)
  pad.buttons[2].pressed = pad.buttons[3].pressed = false
  assert.ok(!inputs.read().drift && !inputs.read().reset)
})

test('keyboard throttle works on a touchscreen laptop and releases independently', () => {
  const { inputs } = setup(true)
  const key = (code, type) => window.dispatchEvent(Object.assign(new Event(type), { code }))
  key('ArrowUp', 'keydown')
  assert.equal(inputs.read().gas, true)
  key('KeyW', 'keydown')
  key('ArrowUp', 'keyup')
  assert.equal(inputs.read().gas, true)
  key('KeyW', 'keyup')
  assert.equal(inputs.read().gas, false)
})
