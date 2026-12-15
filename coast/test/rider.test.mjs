import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('shipped rider binds all three spine sections and both articulated boots', () => {
  const file = readFileSync(new URL('../public/art/rider.glb', import.meta.url))
  assert.equal(file.toString('ascii', 0, 4), 'glTF')
  const model = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)))
  const joints = new Set(model.skins.flatMap(skin => skin.joints.map(i => model.nodes[i].name)))
  for (const joint of ['lumbar', 'thorax', 'spine', 'boot_L', 'boot_R', 'wrist_L', 'wrist_R']) {
    assert.equal(joints.has(joint), true, joint)
  }
  const shell = model.meshes.flatMap(m => m.primitives)
    .find(p => model.materials[p.material].name === 'Racing helmet')
  const uv = model.accessors[shell.attributes.TEXCOORD_0]
  assert.equal(uv.type, 'VEC2')
  assert.equal(uv.count, model.accessors[shell.attributes.POSITION].count)
})
