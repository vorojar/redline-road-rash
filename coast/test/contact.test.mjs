import test from 'node:test'
import assert from 'node:assert/strict'
import { Sprint, STEP, control } from '../src/race.ts'
import { strikeContact } from '../src/contact.ts'

test('two bikes inside the old range can be out of reach on either side', () => {
  const r = new Sprint(true, 200)
  for (const side of [-1, 1]) {
    const b = r.you,
      target = r.pack[0]
    Object.assign(b, { s: 58, x: 0, side, swing: 0.276 })
    Object.assign(target, { s: 59.4, x: side * 1.5 })
    for (const kick of [true, false]) {
      b.kick = kick
      assert.equal(strikeContact(b, target, 1), undefined)
      target.s = 58
      target.x = side * 1.15
      const result = strikeContact(b, target, 1)
      assert.equal(result?.zone, kick ? 'lower' : 'upper')
      Object.assign(target, { s: 59.4, x: side * 1.5 })
    }
  }
  r.dispose()
})

test('punch and kick make distinct contact flashes, sound and hit pauses', () => {
  const r = new Sprint(true, 200)
  r.start()
  // Exercise unarmed combos in isolation. An equipped move replaces a kick.
  r.gear.items = []
  for (const rival of r.pack) rival.gear = null
  const strikes = []
  for (let i = 0; i < 1800 && r.phase !== 'finish'; i++) {
    const count = r.hits
    r.tick(STEP, { ...control(), gas: true, attack: r.time % 0.62 < 0.19 })
    if (r.hits > count) strikes.push([r.events.at(-1), r.hitStop, r.burst.y])
  }
  assert.ok(strikes.some(([cue, delay, y]) => cue === 'impact' && delay === 0.048 && y > 1))
  assert.ok(strikes.some(([cue, delay, y]) => cue === 'kick' && delay === 0.073 && y < 1))
  r.dispose()
})
