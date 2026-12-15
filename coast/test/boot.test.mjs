import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, statSync, readdirSync } from 'node:fs'
import { graphics, retryURL, assetPath } from '../src/boot.ts'
test('Android chooses WebGL even when Chrome exposes WebGPU and the tablet has a mouse', () => {
  const mali = 'Mozilla/5.0 (Linux; Android 10; K) Chrome/158.0.0.0 Mobile Safari/537.36'
  assert.deepEqual(graphics(mali, false, ''), { mobile: true, gl: true })
  assert.deepEqual(graphics('Macintosh', false, ''), { mobile: false, gl: false })
  assert.deepEqual(graphics('Macintosh', true, ''), { mobile: true, gl: true })
  assert.deepEqual(graphics('Macintosh', false, '?gl'), { mobile: false, gl: true })
})
test('lost device retries at most once, preserving manual mode, test isolation and hash', () => {
  const first = retryURL('https://localhost/game/?test&manual#track')
  assert.equal(first.searchParams.has('test'), true)
  assert.equal(first.searchParams.has('manual'), true)
  assert.equal(first.hash, '#track')
  assert.equal(first.searchParams.has('gl'), true)
  assert.equal(retryURL(first.href), null)
})
test('mobile assets keep four rider shapes, wheels and fit the preload budget', () => {
  const dir = new URL('../public/art/mobile/', import.meta.url)
  const files = readdirSync(dir)
  assert.ok(files.reduce((total, f) => total + statSync(new URL(f, dir)).size, 0) < 2800000)
  for (const file of [
    'rider.glb',
    'ratchet.glb',
    'phantom.glb',
    'revenant.glb',
    'rock_diff.jpg',
    'rock_nor_gl.jpg',
    'horizon.webp',
    'road_NormalGL.webp',
    'road_Color.webp',
    'road_Roughness.webp',
    'garden.webp',
    'port.webp',
    'districts.webp',
    'cypress.webp',
  ]) {
    const url = new URL(assetPath(file, true), new URL('../public/', import.meta.url))
    const bytes = readFileSync(url)
    assert.ok(bytes.length > 1000, file)
    if (!file.endsWith('.glb')) continue
    const doc = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12)))
    if (file === 'rider.glb') {
      for (const mesh of doc.meshes)
        assert.deepEqual(mesh.extras.targetNames, ['Rook', 'Apex', 'Bruno', 'Vega'])
    } else
      for (const name of ['WheelFront', 'WheelRear'])
        assert.equal(doc.nodes.filter((n) => n.name === name).length, 1)
  }
  assert.equal(assetPath('rider.glb', false), './art/rider.glb?v=7')
})

import { nearby, span } from '../src/sections.ts'
test('adjacent mobile road chunks cover the camera from start to finish and after replay jumps', () => {
  const end = 3706
  assert.deepEqual(nearby(0, end), [
    [0, 200],
    [200, 400],
    [400, 600],
  ])
  for (const station of [
    3600,
    35,
    1700,
    812,
    0,
    -15,
    ...Array.from({ length: 366 }, (_, i) => i * 10),
  ]) {
    const ranges = nearby(station, end)
    assert.ok(ranges.length <= 5)
    assert.ok(ranges[0][0] <= Math.max(station - 330, 0))
    assert.ok(ranges.at(-1)[1] >= Math.min(station + 460, end))
    ranges.forEach(([from, to], i) => {
      if (i) assert.equal(from, ranges[i - 1][1])
      assert.ok(to > from && to - from <= span)
      assert.equal(from % 40, 0)
    })
  }
})
