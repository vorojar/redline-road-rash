import test from 'node:test'
import assert from 'node:assert/strict'
import { Sprint, control, STEP } from '../src/race.ts'

function simulate(input, check) {
  const r = new Sprint()
  r.start()
  let kicks = 0,
    braked = false,
    swung = false
  try {
    for (let i = 0; i < 1900 && r.phase !== 'finish'; i++) {
      r.tick(STEP, { ...control(), ...input(r) })
      const p = r.you
      if (p.braking && p.s < 110) braked = true
      if (!swung && p.swing > 0 && p.kick) kicks++
      swung = p.swing > 0
      assert.ok(Math.abs(p.x) < 5.4)
    }
    assert.equal(r.phase, 'finish')
    assert.equal(r.falls, 0)
    assert.equal(r.impacts, 0)
    check(r, kicks, braked)
  } finally {
    r.dispose()
  }
}
test('zero input starts, brakes for bends and reaches 200 m without crashing', () => {
  simulate(
    () => ({}),
    (r, kicks, braked) => {
      assert.ok(braked)
      assert.equal(r.you.s, 200)
      assert.equal(r.hits, 0)
      assert.ok(r.time < 11)
      assert.ok(r.you.balance < 100)
    },
  )
})
test('attack alone selects a side and chains punches into kicks and knockouts', () => {
  simulate(
    (r) => ({ attack: r.time % 0.62 < 0.19 }),
    (r, kicks) => {
      assert.ok(kicks >= 1 && r.hits >= 4 && r.knockouts >= 2)
      assert.equal(r.place, 1)
    },
  )
})
for (const steer of [-1, 1])
  test('holding steering stays clear of guardrails and traffic ' + steer, () => {
    simulate(
      () => ({ steer }),
      (r) => assert.equal(Math.sign(r.you.x), steer),
    )
  })
test('brake holds still without reversing, pause freezes and restarting keeps assist', () => {
  const r = new Sprint()
  r.start()
  for (let i = 0; i < 375; i++) r.tick(STEP, { ...control(), brake: true })
  assert.equal(r.you.v, 0)
  r.pause()
  const t = r.time
  r.tick(STEP, control())
  assert.equal(r.time, t)
  r.resume()
  r.tick(STEP, control())
  assert.ok(r.you.v > 0)
  r.start()
  assert.ok(r.assisted && r.time === 0 && r.hits === 0)
  r.dispose()
})
