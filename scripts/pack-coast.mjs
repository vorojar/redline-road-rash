import { NodeIO } from '@gltf-transform/core'
import { mkdir } from 'node:fs/promises'
import { EXTTextureWebP, ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { weld, simplify, meshopt } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready])
const mobile = process.argv.includes('--mobile')
const art = 'coast/public/art/'
const out = mobile ? art + 'mobile/' : art
if (mobile) {
  await mkdir(out, { recursive: true })
  const sizes = {
    'horizon.webp': 1360,
    'districts.webp': 768,
    'port.webp': 768,
    'garden.webp': 704,
    'road_Color.webp': 512,
    'road_Roughness.webp': 384,
    'road_NormalGL.webp': 512,
    'rock_diff.jpg': 384,
    'rock_nor_gl.jpg': 384,
    'cypress.webp': 384,
  }
  for (const [file, width] of Object.entries(sizes))
    await sharp(art + file)
      .resize({ width })
      .webp({ quality: file === 'horizon.webp' ? 82 : 70 })
      .toFile(out + file.replace('.jpg', '.webp'))
}
// Sculpt the four riders in bind space, before packing. Blend at the seams of
// the gloves, neck and boots to keep the contact points on the original rig.
function profiles(doc) {
  const root = doc.getRoot()
  const bell = (a, b, w) => Math.exp(-(((a - b) / w) ** 2))
  for (const mesh of root.listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const pos = prim.getAttribute('POSITION')
      const helmet = ['Racing helmet', 'Helmet mirror visor'].includes(prim.getMaterial().getName())
      for (const [name, arm, chest, waist, thigh, crest] of [
        ['Rook', 0.04, 0.04, 0.025, 0.025, 0.004],
        ['Apex', -0.04, -0.055, -0.08, -0.04, 0.015],
        ['Bruno', 0.14, 0.13, 0.105, 0.1, 0.009],
        ['Vega', -0.08, -0.085, -0.155, -0.02, -0.004],
      ]) {
        const deltas = new Float32Array(pos.getCount() * 3)
        for (let i = 0; i < pos.getCount(); i++) {
          const [x, y, z] = pos.getElement(i, [])
          const a = Math.abs(x)
          if (helmet) {
            const brow = bell(y, 1.787, 0.068) * bell(z, 0.086, 0.084)
            deltas[i * 3] = x * crest * 1.2
            deltas[i * 3 + 1] = brow * crest * 0.63
            deltas[i * 3 + 2] = crest * brow
            continue
          }
          const muscle = arm * bell(y, 1.323, 0.177) * bell(a, 0.248, 0.081)
          const trunk =
            (chest * bell(y, 1.394, 0.119) + waist * bell(y, 1.158, 0.118)) * bell(a, 0, 0.206)
          const leg = thigh * bell(y, 0.787, 0.206)
          deltas[i * 3] = x * trunk + Math.sign(x) * ((a - 0.196) * muscle + (a - 0.13) * leg)
          deltas[i * 3 + 2] = z * (trunk + muscle + leg)
        }
        const delta = doc
          .createAccessor(name)
          .setType('VEC3')
          .setArray(deltas)
          .setBuffer(pos.getBuffer())
        prim.addTarget(doc.createPrimitiveTarget(name).setAttribute('POSITION', delta))
      }
    }
    mesh.setWeights([1, 0, 0, 0])
    mesh.setExtras({ ...mesh.getExtras(), targetNames: ['Rook', 'Apex', 'Bruno', 'Vega'] })
  }
}
const bikes = ['phantom', 'revenant']
for (const f of process.argv.includes('--rider')
  ? ['rider']
  : process.argv.includes('--bikes')
    ? bikes
    : ['rider', 'ratchet', ...bikes]) {
  const doc = await io.read((f === 'rider' ? 'work/coast/models/' : 'assets/models/') + f + '.glb')
  const root = doc.getRoot()
  // Remove the stock rear bodywork and plate bracket. The new seat,
  // exhausts and tail are built by coachwork.ts in world metre units.
  if (f === 'ratchet') {
    for (const n of root.listNodes()) {
      if (!n.getMesh()) continue
      for (const p of n.getMesh().listPrimitives()) {
        const m = n.getWorldMatrix(),
          pos = p.getAttribute('POSITION'),
          indices = p.getIndices()
        const a = indices.getArray(),
          keep = []
        for (let i = 0; i < a.length; i += 3) {
          const [x, y, z] = pos.getElement(a[i], [])
          const h = m[1] * x + m[5] * y + m[9] * z + m[13],
            d = m[2] * x + m[6] * y + m[10] * z + m[14]
          if ((h > 0.71 && d > 0.581) || (h > 0.64 && d > 0.93 && n.getName() === 'Shiny_props'))
            continue
          keep.push(a[i], a[i + 1], a[i + 2])
        }
        if (keep.length < a.length) indices.setArray(new a.constructor(keep))
      }
    }
  }
  if (mobile) doc.createExtension(EXTTextureWebP).setRequired(true)
  for (const tex of root.listTextures()) {
    if (mobile) {
      const max = f === 'ratchet' ? 256 : 512
      const source = sharp(tex.getImage()).resize({
        width: max,
        height: max,
        fit: 'inside',
        withoutEnlargement: true,
      })
      tex
        .setImage(
          await source.webp({ quality: f === 'rider' ? 84 : 76, alphaQuality: 94 }).toBuffer(),
        )
        .setMimeType('image/webp')
      continue
    }
    let img = sharp(tex.getImage())
    let alpha = (await img.metadata()).hasAlpha && f == 'rider'
    img.resize({ width: f == 'ratchet' ? 1024 : 2048, withoutEnlargement: true })
    tex
      .setImage(await (alpha ? img.png() : img.jpeg({ quality: 94 })).toBuffer())
      .setMimeType(alpha ? 'image/png' : 'image/jpeg')
  }
  if (mobile) {
    await doc.transform(
      weld(),
      simplify({
        simplifier: MeshoptSimplifier,
        ratio: f === 'rider' ? 0.28 : 0.45,
        error: f === 'rider' ? 0.0035 : 0.004,
      }),
    )
  } else if (f == 'rider')
    await doc.transform(
      weld(),
      simplify({ simplifier: MeshoptSimplifier, ratio: 0.91, error: 0.00032 }),
    )
  if (f === 'rider') profiles(doc)
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
  await io.write(out + f + '.glb', doc)
}
