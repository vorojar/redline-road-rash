import test from 'node:test'
import assert from 'node:assert/strict'
import { Sprint, control, STEP } from '../src/race.ts'
import { at, locate } from '../src/road.ts'
test('continuous coast course keeps combat and traffic past the harbour', () => {
  const r = new Sprint()
  r.start()
  try {
    let early = 0,
      traffic = false,
      peak = 0
    for (let i = 0; i < 21600 && r.phase !== 'finish'; i++) {
      r.tick(STEP, { ...control(), gas: true, attack: r.time % 0.62 < 0.16 })
      peak = Math.max(peak, r.you.v * 3.6)
      if (r.you.s < 200) early = r.hits
      if (r.you.s > 2800 && r.cars.some((c) => Math.abs(c.s - r.you.s) < 5)) traffic = true
    }
    assert.equal(r.phase, 'finish')
    assert.equal(r.you.s, 3600)
    assert.ok(r.time > 59 && r.time < 100)
    assert.ok(peak >= 200 && peak <= 250)
    assert.ok(r.hits > early)
    assert.equal(traffic, true)
    for (let s = 0; s < 3600; s += 17) assert.ok(Math.abs(locate(at(s, 3), s + 1).s - s) < 0.001)
  } finally {
    r.dispose()
  }
})

import { grade, elevation, seaLevel } from '../src/track.ts'
import { LENGTH } from '../src/layout.ts'
import { gearFor, revs } from '../src/powertrain.ts'
test('every metre stays above water and slope agrees with the road mesh', () => {
  for (let s = 0; s <= LENGTH; s++) {
    assert.ok(elevation(s) > seaLevel + 10, 'water at ' + s)
    const slope = (elevation(s + 0.01) - elevation(s - 0.01)) / 0.02
    assert.ok(Math.abs(slope - grade(s)) < 0.00001, 'grade at ' + s)
  }
})
test('boost reaches sixth gear on course without changing distance or speed units', () => {
  const r = new Sprint()
  r.start()
  try {
    let peak = 0
    for (let i = 0; i < 14400 && r.phase !== 'finish'; i++) {
      r.tick(STEP, {
        ...control(),
        gas: true,
        attack: r.time % 0.62 < 0.16,
        boost: r.you.v > 46 && r.you.s > 200,
      })
      if (r.boosting && r.you.posture.gear === 5) peak = Math.max(peak, r.you.v * 3.6)
    }
    assert.equal(r.phase, 'finish')
    assert.equal(r.you.s, LENGTH)
    assert.ok(peak > 220 && peak < 250, String(peak))
    assert.equal(gearFor(52, 5), 5)
    assert.equal(gearFor(30, 5), 3)
    assert.ok(revs(55, 5) < revs(54, 4))
  } finally {
    r.dispose()
  }
})

test('full grid supports eight simultaneous falls and a clean restart', () => {
  const r = new Sprint()
  try {
    r.start()
    assert.equal(r.pack.length, 7)
    assert.equal(r.place, 8)
    for (const b of [r.you, ...r.pack]) r.crash(b, 1)
    for (let i = 0; i < 30; i++) {
      r.field.step()
      for (const b of [r.you, ...r.pack]) b.fall.advance()
    }
    for (const b of [r.you, ...r.pack]) assert.ok(Number.isFinite(b.fall.position.y))
    r.start()
    assert.equal(r.pack.filter((b) => b.fall).length, 0)
    assert.equal(r.pack.length, 7)
  } finally {
    r.dispose()
  }
})
