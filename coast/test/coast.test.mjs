import test from 'node:test'
import assert from 'node:assert/strict'
import { Sprint, control, STEP } from '../src/race.ts'
import { at, locate } from '../src/road.ts'
test('continuous coast course keeps combat and traffic past the harbour', () => {
  const r = new Sprint()
  r.start()
  try {
    let early = 0,
      traffic = false
    for (let i = 0; i < 21600 && r.phase !== 'finish'; i++) {
      r.tick(STEP, { ...control(), attack: r.time % 0.62 < 0.16 })
      if (r.you.s < 200) early = r.hits
      if (r.you.s > 2800 && r.cars.some((c) => Math.abs(c.s - r.you.s) < 5)) traffic = true
    }
    assert.equal(r.phase, 'finish')
    assert.equal(r.you.s, 3600)
    assert.ok(r.time > 100 && r.time < 175)
    assert.ok(r.hits > early)
    assert.equal(traffic, true)
    for (let s = 0; s < 3600; s += 17) assert.ok(Math.abs(locate(at(s, 3), s + 1).s - s) < 0.001)
  } finally {
    r.dispose()
  }
})
