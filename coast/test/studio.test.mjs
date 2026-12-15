import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Sprint, STEP, control } from '../src/race.ts'
import { Tape } from '../src/tape.ts'
import { climate, shelter } from '../src/climate.ts'
import { pilots, machines, climates } from '../src/lineup.ts'
import { resultFor } from '../src/results.ts'
import { pose } from '../src/motion.ts'

function glb(name) {
  const data = readFileSync(new URL('../public/art/' + name + '.glb', import.meta.url))
  return JSON.parse(data.toString('utf8', 20, 20 + data.readUInt32LE(12)))
}
test('each rider has a distinct bind-space sculpt, each bike two rotating axles', () => {
  const model = glb('rider')
  const names = pilots.map((p) => p.name)
  assert.equal(new Set(names).size, 4)
  for (const mesh of model.meshes) {
    assert.deepEqual(mesh.extras.targetNames, names)
    for (const prim of mesh.primitives) {
      assert.equal(prim.targets.length, 4)
      assert.equal(new Set(prim.targets.map((t) => t.POSITION)).size, 4)
    }
  }
  assert.equal(new Set(machines.map((m) => m.asset)).size, 3)
  for (const m of machines) {
    const body = glb(m.asset)
    for (const name of ['WheelFront', 'WheelRear'])
      assert.equal(body.nodes.filter((n) => n.name === name).length, 1)
  }
})
test('full grid retains selected rider and chassis through remount and restart', () => {
  const r = new Sprint()
  try {
    r.dress(3, 2)
    r.start()
    assert.deepEqual([r.you.pilot, r.you.model, r.pack[1].model, r.pack[2].pilot], [3, 2, 0, 0])
    assert.equal(resultFor(8).title, '8th Place')
    assert.throws(() => resultFor(9), RangeError)
    r.phase = 'run'
    r.crash(r.you, 1)
    for (let i = 0; i < 330; i++) r.tick(STEP, { ...control(), gas: true })
    assert.equal(r.you.fall, null)
    assert.deepEqual([r.you.pilot, r.you.model], [3, 2])
    r.start()
    assert.deepEqual([r.you.pilot, r.you.model], [3, 2])
  } finally {
    r.dispose()
  }
})
test('seeking a clash or a crash restores joint coordinates without modifying live bodies', () => {
  const r = new Sprint(),
    tape = new Tape()
  try {
    r.start()
    for (let i = 0; i < 610; i++) {
      r.tick(STEP, { ...control(), gas: true, attack: r.time % 0.62 < 0.16 })
      tape.record(r)
    }
    assert.ok(tape.clashes.length > 0)
    const hit = tape.at(tape.clashes[0])
    assert.equal(hit.clock, hit.burst.at)
    assert.ok(Number.isFinite(pose(hit.you, hit.clock, false).head.x))
    const old = hit.you.s
    r.crash(r.you, -1)
    for (let i = 0; i < 15; i++) {
      r.tick(STEP, { ...control(), gas: true })
      tape.record(r)
    }
    const frame = tape.at(tape.to)
    const hip = frame.you.fall.joints[0].pos.clone()
    assert.notEqual(frame.you.fall.joints[0].pos, r.you.fall.joints[0].pos)
    const count = tape.frames.length
    r.pause()
    tape.record(r)
    assert.equal(tape.frames.length, count)
    r.resume()
    for (let i = 0; i < 25; i++) r.tick(STEP, { ...control(), gas: true })
    assert.ok(hip.distanceTo(r.you.fall.joints[0].pos) > 0.01)
    assert.equal(hip.distanceTo(frame.you.fall.joints[0].pos), 0)
    assert.equal(tape.at(tape.clashes[0]).you.s, old)
    assert.equal(tape.at(-5).time, tape.from)
  } finally {
    r.dispose()
  }
})
test('rain builds and drains over time, night stays dry, sheltered sections block rain', () => {
  const dynamic = climates.indexOf('Dynamic')
  assert.equal(climate(0, 40).wet, 0)
  assert.equal(climate(dynamic, 0).day, 1)
  assert.equal(climate(dynamic, 36).rain, 1)
  assert.ok(climate(dynamic, 36).wet > 0.8)
  assert.equal(climate(dynamic, 55).rain, 0)
  assert.ok(climate(dynamic, 55).wet > 0.5)
  assert.equal(climate(dynamic, 80).night, 1)
  assert.equal(climate(dynamic, 80).wet, 0)
  assert.equal(shelter(1422), 1)
  assert.equal(shelter(1764), 0)
})
