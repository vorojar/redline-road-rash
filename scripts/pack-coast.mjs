import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { weld, simplify, meshopt } from '@gltf-transform/functions'
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer'
import sharp from 'sharp'
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready])
const out = 'coast/public/art/'
for (const f of process.argv.includes('--rider') ? ['rider'] : ['rider', 'ratchet']) {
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
  for (const tex of root.listTextures()) {
    let img = sharp(tex.getImage())
    let alpha = (await img.metadata()).hasAlpha && f == 'rider'
    img.resize({ width: f == 'ratchet' ? 1024 : 2048, withoutEnlargement: true })
    tex
      .setImage(await (alpha ? img.png() : img.jpeg({ quality: 94 })).toBuffer())
      .setMimeType(alpha ? 'image/png' : 'image/jpeg')
  }
  if (f == 'rider')
    await doc.transform(
      weld(),
      simplify({ simplifier: MeshoptSimplifier, ratio: 0.91, error: 0.00032 }),
    )
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
  await io.write(out + f + '.glb', doc)
}
