import * as T from 'three/webgpu'
import { painted } from './paint'
import { compact } from './profile'

const suitWidth = (index: number) => (compact ? 512 : index ? 1024 : 2048)
const teams = ['REDLINE', 'STRADA', 'CORSA', 'ALPINA']
const ink = '#10151f',
  milk = '#fff3dc',
  gold = '#ffbe52'
type Pen = CanvasRenderingContext2D
function drawing(g: Pen) {
  const polygon = (color: string, ...xy: number[]) => {
    g.beginPath()
    for (let i = 0; i < xy.length; i += 2) g.lineTo(xy[i], xy[i + 1])
    g.closePath()
    g.fillStyle = color
    g.fill()
  }
  const seam = (...xy: number[]) => {
    g.save()
    g.beginPath()
    for (let i = 0; i < xy.length; i += 2) g.lineTo(xy[i], xy[i + 1])
    g.lineJoin = 'round'
    for (const [width, color] of [
      [8, '#06080cbf'],
      [4, '#25262e'],
      [1.6, '#e6d6bbba'],
    ] as const) {
      g.lineWidth = width
      g.strokeStyle = color
      if (width < 2) g.setLineDash([4, 4])
      g.stroke()
    }
    g.restore()
  }
  const print = (s: string, x: number, y: number, size: number, width: number, color: string) => {
    g.fillStyle = color
    g.font = 'italic 800 ' + size + 'px "Barlow Condensed",sans-serif'
    g.textAlign = 'center'
    g.fillText(s, x, y, width)
  }
  return { polygon, seam, print }
}
// Hand-authored split-flash insignia. Both wings share a common centreline.
function crest(g: Pen, x: number, y: number, scale: number) {
  const { polygon } = drawing(g)
  g.save()
  g.translate(x, y)
  g.scale(scale, scale)
  for (const k of [-1, 1]) {
    g.save()
    g.scale(k, 1)
    polygon(milk, 14, -12, 92, -35, 73, -12, 15, 0)
    polygon(milk, 14, 5, 67, -5, 48, 11, 12, 15)
    polygon(gold, 10, 20, 41, 17, 10, 31)
    g.restore()
  }
  polygon(gold, 1, -29, 16, -29, 3, -5, 13, -5, -12, 32, -4, 5, -15, 5)
  g.restore()
}

export function helmetFinish(tint: T.Color, number: string, index: number) {
  const red = '#' + tint.getHexString()
  const width = suitWidth(index)
  const map = painted(width, width / 2, (g) => {
    g.scale(g.canvas.width / 1200, g.canvas.height / 600)
    const { polygon, print } = drawing(g)
    g.fillStyle = index === 3 ? ink : red
    g.fillRect(0, 0, 1200, 600)
    for (const k of [-1, 1]) {
      g.save()
      g.translate(600, 0)
      g.scale(k, 1)
      polygon(ink, 0, 0, 120, 0, 57, 212, 150, 336, 0, 459)
      polygon(milk, 148, 0, 186, 0, 90, 175, 206, 330, 51, 409, 151, 339, 61, 185)
      polygon(gold, 126, 0, 137, 0, 58, 185, 116, 282, 50, 189)
      polygon(ink, 0, 476, 188, 368, 423, 154, 301, 350, 212, 423, 452, 366, 310, 514, 0, 576)
      polygon(milk, 22, 479, 165, 405, 271, 333, 181, 430)
      polygon(gold, 130, 460, 298, 399, 188, 456)
      polygon(ink, 209, 0, 281, 0, 122, 184)
      for (let j = 0; j < 4; j++)
        for (let i = 0; i < 9; i++) {
          if ((i + j) % 2) continue
          const x = 124 + i * 19 + j * 6,
            y = 192 - i * 10 + j * 19
          polygon('#10141eae', x, y, x + 19, y - 10, x + 25, y + 9, x + 6, y + 19)
        }
      g.restore()
    }
    g.fillStyle = ink
    g.fillRect(0, 538, 1200, 62)
    g.fillStyle = red
    g.fillRect(0, 552, 1200, 8)
    crest(g, 600, 294, 1.08)
    print(teams[index], 600, 386, 43, 118, milk)
    print(number, 600, 537, 56, 59, milk)
    for (let i = 0; i < 2; i++) print(number, 300 + i * 600, 309, 110, 105, milk)
  })
  map.flipY = false
  map.wrapS = T.RepeatWrapping
  return new T.MeshPhysicalMaterial({
    map,
    side: T.DoubleSide,
    metalness: 0.24,
    roughness: 0.27,
    clearcoat: 1,
    clearcoatRoughness: 0.105,
    envMapIntensity: 1.5,
  })
}

export function teamJacket(tint: T.Color, number: string, index: number, grain: T.Texture) {
  const color = '#' + tint.getHexString()
  const width = suitWidth(index)
  const map = painted(width, width / 2, (g) => {
    g.scale(g.canvas.width / 1200, g.canvas.height / 600)
    const { polygon, seam, print } = drawing(g)
    const main = [ink, color, '#452f20', milk][index]
    const stripe = [color, milk, color, ink][index]
    g.fillStyle = main
    g.fillRect(0, 0, 1200, 600)
    for (const k of [-1, 1]) {
      g.save()
      g.translate(600, 0)
      g.scale(k, 1)
      // Side stretch gussets, quilted yoke, reflective piping and kidney belt.
      polygon(ink, 0, 465, 96, 417, 153, 296, 193, 143, 347, 79, 419, 521, 0, 559)
      polygon('#303442', 166, 384, 208, 198, 291, 146, 313, 205, 226, 403, 144, 472)
      for (let row = 0; row < 14; row++) {
        const y = 229 + row * 13
        polygon(
          '#111520',
          210 - row * 3,
          y,
          299 - row * 4,
          y - 38,
          299 - row * 4,
          y - 31,
          210 - row * 3,
          y + 8,
        )
      }
      polygon(stripe, 0, 184, 138, 123, 257, 89, 295, 111, 169, 157, 59, 206)
      polygon(ink, 0, 0, 220, 0, 179, 99, 81, 123, 0, 157)
      polygon(color, 0, 130, 108, 97, 178, 82, 163, 94, 0, 148)
      polygon(ink, 0, 184, 117, 148, 174, 130, 142, 327, 105, 410, 0, 459)
      polygon(stripe, 121, 366, 152, 249, 149, 204, 215, 138, 175, 236)
      polygon(gold, 113, 393, 153, 276, 160, 264, 129, 358)
      polygon(main, 13, 487, 162, 391, 258, 360, 199, 425, 64, 494)
      seam(0, 171, 91, 139, 172, 115, 238, 75)
      seam(0, 472, 109, 422, 161, 360, 196, 241)
      for (let j = 0; j < 7; j++) {
        const y = 468 + j * 11
        polygon('#343943', 0, y, 94, y - 15, 166, y - 32, 166, y - 26, 94, y - 9, 0, y + 6)
      }
      polygon(ink, 0, 533, 161, 491, 348, 481, 496, 562, 0, 580)
      polygon(color, 0, 551, 258, 507, 341, 508, 153, 540, 0, 561)
      g.restore()
    }
    crest(g, 600, 108, 0.72)
    if (index === 0) {
      for (const k of [-1, 1]) {
        g.save()
        g.translate(600, 0)
        g.scale(k, 1)
        polygon(color, 28, 358, 169, 162, 192, 154, 149, 272, 104, 297, 66, 388)
        seam(26, 355, 165, 164, 189, 149)
        g.restore()
      }
    }
    // Team numeral with an off-register colour edge and a narrow keyline.
    g.save()
    g.translate(600, 330)
    if (index === 0) g.scale(0.68, 0.68)
    g.transform(1, -0.075, -0.085, 1, 0, 0)
    g.font = 'italic 800 279px "Barlow Condensed",sans-serif'
    g.textAlign = 'center'
    g.lineJoin = 'round'
    g.lineWidth = 16
    g.strokeStyle = ink
    g.strokeText(number, 0, 68, 197)
    g.fillStyle = index === 2 ? color : '#d44726'
    g.fillText(number, 4, 74, 197)
    g.fillStyle = milk
    g.fillText(number, 0, 65, 197)
    g.restore()
    print(teams[index], 600, 431, 27, 123, milk)
    g.fillStyle = ink
    g.fillRect(0, 560, 1200, 40)
    seam(0, 565, 1200, 565)
    print('R L   /   ' + number, 600, 591, 21, 95, milk)
    const ao = g.createLinearGradient(0, 0, 0, 600)
    for (const [at, shade] of [
      [0, '#050611af'],
      [0.185, '#00000000'],
      [0.54, '#17203409'],
      [0.92, '#05081544'],
      [1, '#03050898'],
    ] as const)
      ao.addColorStop(at, shade)
    g.fillStyle = ao
    g.fillRect(0, 0, 1200, 600)
  })
  return new T.MeshPhysicalMaterial({
    map,
    roughness: index === 0 ? 0.72 : 0.88,
    roughnessMap: grain,
    bumpMap: grain,
    bumpScale: 0.0011,
    sheen: 0.28,
    sheenColor: new T.Color(0xb6bfd8),
    sheenRoughness: 0.53,
  })
}

// Fit an independent garment mesh to the same exported bones as the underlying
// body. Weights vary continuously across the lower back, ribs and shoulders.
export function fitBack(rider: T.Object3D, material: T.Material, geometry: T.BufferGeometry) {
  const rig = ['lumbar', 'thorax', 'spine'].map((name) => rider.getObjectByName(name) as T.Bone)
  const p = geometry.getAttribute('position'),
    indices: number[] = [],
    weights: number[] = []
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    const waist = T.MathUtils.smoothstep(y, 0.03, 0.28),
      chest = T.MathUtils.smoothstep(y, 0.28, 0.44)
    indices.push(0, 1, 2, 0)
    weights.push(1 - waist, waist - chest, chest, 0)
  }
  geometry.translate(0, 1.06, 0)
  geometry.setAttribute('skinIndex', new T.Uint16BufferAttribute(indices, 4))
  geometry.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
  const mesh = new T.SkinnedMesh(geometry, material)
  rider.add(mesh)
  rider.updateMatrixWorld(true)
  mesh.bind(new T.Skeleton(rig))
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  return mesh
}

// Longitudinal stretch panels on the outer thigh, accordion leather behind
// the knee and two wraparound reflective bands above the heel.
export function legPanels(tint: T.Color, index: number, grain: T.Texture, boot = false) {
  const color = '#' + tint.getHexString()
  const map = painted(512, 512, (g) => {
    const { polygon, seam, print } = drawing(g)
    g.fillStyle = boot ? '#1e2430' : ['#2b2d37', '#19344a', '#312f35', '#414453'][index]
    g.fillRect(0, 0, 512, 512)
    for (const x of [0, 256, 512]) {
      g.save()
      g.translate(x, 0)
      for (const k of [-1, 1]) {
        g.save()
        g.scale(k, 1)
        polygon(ink, 0, 0, 103, 0, 69, 132, 86, 308, 26, 419, 0, 403)
        for (let i = 0; i < (boot ? 6 : 9); i++) {
          const y = 45 + i * 13
          polygon('#41444d', 0, y, 72, y - 31, 64, y - 20, 0, y + 7)
        }
        polygon(color, 14, 389, 58, 312, 82, 112, 124, 47, 101, 338, 26, 481)
        polygon(milk, 32, 381, 86, 306, 89, 198, 108, 156, 103, 315)
        seam(0, 416, 64, 338, 78, 282, 100, 70)
        g.restore()
      }
      // Lower limb axes run downwards from hip to knee and knee to ankle.
      g.translate(0, 251)
      g.rotate(Math.PI)
      if (boot) crest(g, 0, 0, 0.61)
      else print(teams[index], 0, 10, 34, 113, milk)
      g.restore()
    }
    if (boot) {
      g.fillStyle = ink
      g.fillRect(0, 346, 512, 60)
      g.fillStyle = color
      g.fillRect(0, 355, 512, 24)
      g.fillStyle = milk
      g.fillRect(0, 385, 512, 9)
    }
    seam(0, 17, 512, 17)
    seam(0, 492, 512, 492)
  })
  return new T.MeshStandardMaterial({
    map,
    roughness: boot ? 0.44 : 0.56,
    bumpMap: grain,
    bumpScale: 0.0009,
  })
}
