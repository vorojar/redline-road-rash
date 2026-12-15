import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Sprint, control, STEP } from '../src/race.ts'
import { freshGear, kinds, capacity } from '../src/gear.ts'
import { gearSound } from '../src/gear-sound.ts'
import { pose } from '../src/motion.ts'

test('all three types appear from the harbor to the last straight', () => {
  const r = new Sprint()
  const last = r.gear.items.at(-1).s
  assert.ok(last > 3300 && last < 3600)
  for (const s of new Set(r.gear.items.map((item) => item.s))) {
    const row = r.gear.items.filter((item) => item.s === s)
    assert.equal(row.length, 3)
    assert.deepEqual(new Set(row.map((item) => item.gear.kind)), new Set(kinds))
    assert.ok(row.every((item) => Math.abs(item.x) < 4))
  }
  assert.deepEqual(
    r.pack.map((b) => b.gear.kind),
    [...kinds, 'iron', 'chain', 'wood', 'wood'],
  )
})

test('a high speed crossing equips once, rivals can win the same pickup by crossing first', () => {
  const r = new Sprint()
  const a = r.you,
    b = r.pack[0]
  r.gear.items = [{ s: 70, x: 0, gear: freshGear('chain') }]
  Object.assign(a, { x: 0.65, s: 70.3 })
  Object.assign(b, { x: -0.65, s: 70.6, gear: null })
  r.gear.collect(r, [a, b], [69.65, 69.99], STEP)
  assert.equal(b.gear.kind, 'chain')
  assert.equal(a.gear, null)
  assert.equal(r.gear.items.length, 0)
  r.gear.items = [{ s: 71, x: 0, gear: freshGear('wood') }]
  Object.assign(a, { x: 3, s: 71.1 })
  r.gear.collect(r, [a], [70.7], STEP)
  assert.equal(a.gear, null)
  a.x = 0
  r.gear.collect(r, [a], [70.7], STEP)
  assert.equal(a.gear.charges, capacity)
  assert.equal(r.gear.collected, 1)
  r.gear.collect(r, [a], [70.7], STEP)
  assert.equal(r.gear.collected, 1)
})

test('a perfect block takes the rival slot, an early block leaves both unchanged', () => {
  for (const perfect of [false, true]) {
    const r = new Sprint(false, 200)
    r.start()
    try {
      r.gear.items = []
      r.you.gear = freshGear('chain')
      const rival = r.pack[0],
        prize = rival.gear
      const ride = (frames, guard = false) => {
        for (let i = 0; i < frames; i++) r.tick(STEP, { ...control(), gas: true, guard })
      }
      ride(270)
      ride(perfect ? 221 : 171)
      const before = r.you.gear
      ride(perfect ? 25 : 75, true)
      assert.equal(r.blocks, 1)
      assert.equal(r.gear.steals, perfect ? 1 : 0)
      assert.equal(rival.gear, perfect ? before : prize)
      assert.equal(r.you.gear, perfect ? prize : before)
      assert.equal(r.events.includes('steal'), perfect)
    } finally {
      r.dispose()
    }
  }
})

test('only the captured bonus is consumed, shield and combo resolve independently', () => {
  const r = new Sprint(),
    a = r.you,
    b = r.pack[0]
  r.fuel = 0
  a.swingGear = a.gear = freshGear('wood')
  b.gear = null
  r.gear.bonus(r, a, b)
  assert.equal(r.fuel, 0.32)
  assert.equal(a.gear.charges, capacity - 1)
  a.gear = freshGear('chain')
  r.gear.bonus(r, a, b)
  assert.equal(a.gear.charges, capacity)
  a.swingGear = a.gear
  a.cool = 0.4
  b.gear = freshGear('iron')
  const result = r.gear.bonus(r, a, b)
  assert.deepEqual(result, { armor: true, chain: true })
  assert.ok(a.cool < 0.25)
  assert.equal(b.gear.charges, capacity - 1)
  assert.equal(r.burst.effect, 'iron')
  for (let i = 0; i < capacity - 1; i++) r.gear.bonus(r, a, b)
  assert.equal(a.gear, null)
  assert.equal(b.gear, null)
  assert.equal(r.gear.message, 'Gear depleted')
})

test('a dropped item is recoverable after remount, retains charges, then cannot be cloned', () => {
  const r = new Sprint(),
    b = r.you
  Object.assign(b, { s: 200, x: 1, v: 45, gear: { kind: 'iron', charges: 2 } })
  r.gear.items = []
  r.gear.drop(r, b)
  const pickup = r.gear.items[0]
  for (let i = 0; i < 200; i++) pickup.launch.advance(pickup, STEP, r.distance)
  assert.equal(b.gear, null)
  assert.equal(r.gear.items.length, 1)
  b.s = pickup.s + 0.1
  b.x = pickup.x
  r.gear.collect(r, [b], [pickup.s - 0.3], STEP)
  assert.equal(b.gear, null)
  r.clock += 4
  r.gear.collect(r, [b], [pickup.s - 0.3], STEP)
  assert.deepEqual(b.gear, { kind: 'iron', charges: 2 })
  assert.equal(r.gear.items.length, 0)
  assert.equal(r.gear.collected, 1)
})

test('KO transfer, crash, pause and restart do not carry over inventory or effects', () => {
  const r = new Sprint()
  r.start()
  try {
    for (let i = 0; i < 530 && r.knockouts === 0; i++)
      r.tick(STEP, { ...control(), gas: true, attack: r.time % 0.62 < 0.16 })
    assert.equal(r.knockouts, 1)
    assert.equal(r.gear.steals, 1)
    assert.equal(r.you.gear.kind, 'wood')
    assert.equal(r.pack[0].gear, null)
    r.crash(r.you, -1)
    assert.equal(r.you.gear, null)
    assert.equal(r.gear.items.filter((item) => item.launch).length, 1)
    r.pause()
    const clock = r.clock
    r.tick(STEP, control())
    assert.equal(r.clock, clock)
    r.start()
    assert.equal(r.gear.items.filter((item) => item.launch).length, 0)
    assert.equal(r.gear.steals + r.gear.collected, 0)
    assert.equal(r.gear.message, '')
    assert.equal(r.you.gear, null)
    assert.deepEqual(
      r.pack.map((b) => b.gear.kind),
      [...kinds, 'iron', 'chain', 'wood', 'wood'],
    )
  } finally {
    r.dispose()
  }
})

test('bonus animations vary anticipation without changing reach at contact', () => {
  const b = new Sprint().you
  const poses = kinds.map((kind) => {
    b.swingGear = b.gear = freshGear(kind)
    b.swing = 0.395
    const draw = pose(b, 1, false).limb(1).hand
    b.swing = 0.276
    const contact = pose(b, 1, false).limb(1).hand
    return { draw, contact }
  })
  for (let i = 1; i < poses.length; i++) {
    assert.ok(poses[i].draw.distanceTo(poses[0].draw) > 0.05)
    assert.ok(poses[i].contact.distanceTo(poses[0].contact) < 0.001)
  }
})

test('six separate arcade sound envelopes fit on the existing bus and fade to silence', () => {
  const clips = [...kinds, 'drop', 'pickup', 'steal'].map(gearSound)
  for (const { samples, rate } of clips) {
    const peak = samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
    assert.ok(peak > 0.1 && peak < 1)
    assert.ok(samples.length < rate * 0.65)
    assert.ok(Math.abs(samples.at(-1)) < 0.001)
  }
  assert.equal(new Set(clips.map((c) => c.samples.length)).size, 6)
})

import { HangingChain, linkPitch, LooseGear, links } from '../src/gear-motion.ts'
import { riderFrame } from '../src/contact.ts'
import { heading } from '../src/road.ts'
import { floorHeight } from '../src/physics.ts'
import { animate } from '../src/motion.ts'

test('gravity, lean and braking preserve the wrist anchor and all ten link lengths', () => {
  const r = new Sprint()
  const b = r.you,
    chain = new HangingChain()
  b.gear = freshGear('chain')
  b.posture.carry = 1
  b.s = 350
  for (let i = 0; i < 960; i++) {
    const time = i * STEP
    b.v = i < 120 ? 0 : Math.min(56, (i - 120) * 0.16, (960 - i) * 0.28)
    b.s += b.v * STEP
    b.tilt = i < 120 ? 0 : Math.sin(time * 4) * 0.54
    b.braking = i > 760
    b.course = heading(b.s)
    animate(b, STEP)
    chain.update(b, time, STEP)
    const wrist = riderFrame(b).world(pose(b, time, false).limb(1).hand)
    assert.ok(chain.points[0].distanceTo(wrist) < 1e-8)
    for (let n = 1; n <= links; n++) {
      const p = chain.points[n]
      assert.ok(Math.abs(p.distanceTo(chain.points[n - 1]) - linkPitch) < 1e-7)
      assert.ok(p.y > floorHeight(b.s, b.x))
    }
    if (i === 119) assert.ok(wrist.y - chain.points.at(-1).y > 0.79)
  }
  r.dispose()
})

test('a loose item starts at the glove, moves forward, drops and settles on the road', () => {
  const r = new Sprint(),
    b = r.you
  Object.assign(b, { s: 90, x: 0, v: 32, course: heading(90), gear: freshGear('iron') })
  b.posture.carry = 1
  const loose = new LooseGear(b, 1)
  const wrist = riderFrame(b).world(pose(b, 1, false).limb(1).hand)
  assert.ok(loose.position.distanceTo(wrist) < 1e-8)
  const item = { s: b.s, x: b.x }
  const vertical = loose.velocity.y
  loose.advance(item, STEP, r.distance)
  assert.ok(loose.velocity.y < vertical)
  for (let i = 0; i < 360; i++) {
    loose.advance(item, STEP, r.distance)
    assert.ok(loose.position.y >= floorHeight(item.s, item.x))
  }
  assert.ok(item.s > 100)
  assert.equal(loose.settled, true)
  r.dispose()
})

test('pause freezes every link and resume continues simulation', () => {
  const r = new Sprint()
  r.start()
  for (let i = 0; i < 320; i++) r.tick(STEP, { ...control(), gas: true })
  const b = r.pack[2]
  const before = b.chain.points.map((p) => p.clone())
  r.pause()
  for (let i = 0; i < 60; i++) r.tick(STEP, control())
  assert.deepEqual(b.chain.points, before)
  r.resume()
  r.tick(STEP, control())
  assert.ok(before.at(-1).distanceTo(b.chain.points.at(-1)) > 0)
  r.dispose()
})

test('release preserves chain motion and constraints through the first bounce', () => {
  const r = new Sprint(),
    b = r.you
  Object.assign(b, {
    s: 100,
    x: 0,
    v: 24,
    course: heading(100),
    gear: freshGear('chain'),
    chain: new HangingChain(),
  })
  b.chain.update(b, 0, STEP)
  const original = b.chain
  r.gear.drop(r, b)
  const item = r.gear.items.at(-1)
  assert.equal(b.chain, null)
  assert.equal(item.launch.chain, original)
  for (let i = 0; i < 120; i++) {
    item.launch.advance(item, STEP, r.distance)
    assert.ok(original.points[0].distanceTo(item.launch.position) < 1e-8)
    for (let j = 1; j <= links; j++)
      assert.ok(Math.abs(original.points[j].distanceTo(original.points[j - 1]) - linkPitch) < 1e-7)
  }
  assert.ok(item.s > 106)
  r.dispose()
})

for (const kind of kinds) {
  test(
    kind +
      ' uses one attack input, changes hands continuously and reports one contact on either side',
    () => {
      for (const side of [-1, 1]) {
        const r = new Sprint()
        try {
          r.start()
          r.gear.items = []
          for (let i = 0; i < 270; i++) r.tick(STEP, control())
          const b = r.you
          b.gear = freshGear(kind)
          b.posture.carry = 1
          r.combo = 1
          r.comboLife = 1
          Object.assign(r.pack[0], { x: b.x + side * 1.2, s: 0.4, gear: null })
          let wrist, extension
          for (let i = 0; i < 54; i++) {
            r.tick(STEP, { ...control(), gas: true, attack: i === 0 })
            const sample = pose(b, r.clock, false)
            const limb = sample.limb(sample.side)
            assert.equal(b.kick, false)
            assert.equal(limb.holding, true)
            if (wrist) assert.ok(limb.hand.distanceTo(wrist) < 0.15)
            wrist = limb.hand
            assert.ok(Math.abs(limb.gripAxis.length() - 1) < 1e-7)
            if (b.chain) assert.ok(b.chain.points[0].distanceTo(riderFrame(b).world(wrist)) < 1e-7)
            if (b.landed) {
              if (extension !== undefined) assert.ok(sample.extension <= extension)
              extension = sample.extension
            }
          }
          assert.equal(b.gripSide, side)
          assert.equal(r.hits, 1)
          assert.equal(r.burst.effect, kind)
          assert.deepEqual(
            r.events.filter(
              (c) =>
                c.startsWith('hit-') ||
                c.startsWith('move-') ||
                ['swish', 'impact', 'kick'].includes(c),
            ),
            ['move-' + kind, 'hit-' + kind],
          )
        } finally {
          r.dispose()
        }
      }
    },
  )

  test(kind + ' misses play only the move sound and preserve all charges', () => {
    const r = new Sprint()
    try {
      r.start()
      for (let i = 0; i < 270; i++) r.tick(STEP, control())
      r.you.gear = freshGear(kind)
      for (const b of r.pack) b.s += 15
      for (let i = 0; i < 63; i++) r.tick(STEP, { ...control(), gas: true, attack: i === 0 })
      assert.equal(r.events.filter((c) => c === 'move-' + kind).length, 1)
      assert.equal(
        r.events.some((c) => c.startsWith('hit-')),
        false,
      )
      assert.equal(r.hits, 0)
      assert.equal(r.you.gear.charges, capacity)
    } finally {
      r.dispose()
    }
  })
}

test('chain movement sound follows relative motion, ignores steady translation and limits repeats', () => {
  const chain = new HangingChain()
  const tip = chain.points.at(-1)
  tip.x = 0.2
  assert.equal(chain.rattle(1, STEP), true)
  for (const p of chain.points) p.z += 0.3
  assert.equal(chain.rattle(1.4, STEP), false)
  tip.x = 0.3
  assert.equal(chain.rattle(1.5, STEP), true)
  tip.x = 0.38
  assert.equal(chain.rattle(1.56, STEP), false)
})
