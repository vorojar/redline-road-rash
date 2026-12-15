import * as T from 'three/webgpu'
import { at, heading, grade, elevation } from './road'
import { villages, bridges, tunnel, gallery } from './layout'
import { seaLevel } from './track'
import { label } from './paint'

// Batch by road section so distant architecture never enters the draw list.
export function landmarks(scene: T.Scene, low: boolean) {
  const sections = new Map<number, T.Group>()
  const batches = new Map<T.Group, Map<T.BufferGeometry, [T.Matrix4, string][]>>()
  const cube = new T.BoxGeometry(),
    column = new T.CylinderGeometry(0.5, 0.5, 1, 12),
    roof = new T.ConeGeometry(0.7, 1, 4),
    rock = new T.DodecahedronGeometry(0.5)
  const material = new T.MeshStandardMaterial({ roughness: 0.82 })
  const up = new T.Vector3(0, 1, 0)
  function section(s: number) {
    const key = Math.floor(s / 200) * 200 + 100
    if (!sections.has(key)) {
      const g = new T.Group()
      sections.set(key, g)
      batches.set(g, new Map())
      scene.add(g)
    }
    return sections.get(key)!
  }
  function put(
    s: number,
    shape: T.BufferGeometry,
    pos: T.Vector3,
    q: T.Quaternion,
    w: number,
    h: number,
    d: number,
    color: string,
  ) {
    const bin = batches.get(section(s))!
    if (!bin.has(shape)) bin.set(shape, [])
    bin.get(shape)!.push([new T.Matrix4().compose(pos, q, new T.Vector3(w, h, d)), color])
  }
  function box(
    s: number,
    x: number,
    y: number,
    w: number,
    h: number,
    d: number,
    c: string,
    shape: T.BufferGeometry = cube,
    roll = 0,
  ) {
    const q = new T.Quaternion().setFromEuler(
      new T.Euler(0, -heading(s) + (shape === roof ? Math.PI / 4 : 0), roll, 'YXZ'),
    )
    put(s, shape, at(s, x, y), q, w, h, d, c)
  }
  function beam(s: number, a: T.Vector3, b: T.Vector3, r: number, c: string) {
    const dir = b.clone().sub(a)
    put(
      s,
      cube,
      a.clone().lerp(b, 0.5),
      new T.Quaternion().setFromUnitVectors(up, dir.clone().normalize()),
      r,
      dir.length() + 0.06,
      r,
      c,
    )
  }
  const ivory = '#fff0cb',
    red = '#b13929',
    steel = '#263e4a',
    gold = '#ffb835',
    teal = '#14737a'
  for (const [a, b] of bridges) {
    const paint = a < 1000 ? red : teal
    for (const side of [-1, 1]) {
      const x = side * 6.55
      for (let s = a; s < b; s += 5) {
        beam(s, at(s, x, -0.65), at(s + 5, x, -0.65), 1.1, paint)
        beam(s, at(s, x, 1.1), at(s + 5, x, 1.1), 0.13, ivory)
        box(s, x, 0.48, 0.17, 1.3, 0.17, paint)
      }
    }
    for (const s of a < 1000 ? [a + 32, b - 32] : [a + 40, a + 179, b - 179, b - 40]) {
      for (const side of [-1, 1]) {
        const x = side * 6.7
        box(s, x, 0, 1.32, 42, 1.9, paint)
        box(s, x, 20.7, 1.46, 0.6, 2.1, gold)
        box(s, x, 1.5, 1.65, 3, 2.25, steel)
        for (let n = 1; n <= 6; n++)
          for (const sign of [-1, 1]) {
            const t = s + sign * n * 5
            for (let j = 0; j < n; j++) {
              const pt = (k: number) =>
                at(
                  s + sign * k * 5,
                  x,
                  T.MathUtils.lerp(19.8 - n * 0.63, 1.24 + elevation(t) - elevation(s), k / n) +
                    elevation(s) -
                    elevation(s + sign * k * 5),
                )
              beam(s, pt(j), pt(j + 1), 0.096, ivory)
            }
          }
        beam(s, at(s, x, 8.8), at(s, -x, 14.6), 0.42, paint)
      }
      for (const h of [8.5, 15, 19]) box(s, 0, h, 13.5, 0.83, 1.25, paint)
      box(s, 0, 8.1, 11, 0.13, 1.38, gold)
    }
  }
  for (const [a, b] of [gallery, tunnel]) {
    const enclosed = a === tunnel[0]
    const stone = a < 2000 ? '#c59c75' : '#9f9487'
    for (let s = a; s < b; s += 6) {
      for (const side of [-1, 1]) {
        const x = side * 6.65
        if (enclosed) {
          const m = s + 3
          box(m, x, 3, 1.12, 7.5, 8.05, '#484c53')
          for (const y of [0.86, 1.21, 4.5]) {
            beam(
              m,
              at(s, side * 5.98, y),
              at(s + 6, side * 5.98, y),
              0.122,
              y === 1.21 ? gold : ivory,
            )
          }
          box(m, side * 3.12, 7.01, 0.51, 0.21, 4.6, steel)
          if (s === a || s === b - 6) {
            box(s, side * 11.1, 3, 9.7, 14, 5.1, '#695d54', rock)
            box(s, 0, 10, 17, 5, 7, '#8b7865', rock)
          }
        }
        box(s, x, 3.35, 1.15, 7.5, 1.27, stone)
        box(s, x, 0.55, 1.42, 1.18, 1.52, steel)
        box(s, x, 5.8, 1.46, 0.33, 1.52, ivory)
        box(s, x * 0.81, 6.05, 0.68, 3.52, 1.1, stone, cube, side * 0.83)
        beam(s, at(s, x, 7.64), at(s + 6, x, 7.64), 1.28, stone)
        beam(s, at(s, x * 0.52, 7.04), at(s + 6, x * 0.52, 7.04), 0.13, ivory)
      }
      box(s, 0, 7.32, 13.3, 0.56, 1.27, stone)
      const slab = s + 3
      const q = new T.Quaternion().setFromEuler(
        new T.Euler(Math.atan(grade(slab)), -heading(slab), 0, 'YXZ'),
      )
      put(s, cube, at(slab, 0, 7.95), q, 14, 0.81, 6.65, stone)
    }
  }
  for (const [i, [a, b, name]] of villages.entries()) {
    const tint = [teal, red, steel][i % 3]
    const s = a - 9
    box(s, 6.9, 2.35, 0.17, 5, 0.17, steel)
    box(s, 5.52, 4.87, 3.85, 1.09, 0.19, ivory)
    const plaque = new T.Mesh(
      new T.PlaneGeometry(3.7, 0.95),
      new T.MeshBasicMaterial({ map: label(name, ivory, tint) }),
    )
    plaque.position.copy(at(s - 0.13, 5.52, 4.87))
    plaque.rotation.y = -heading(s)
    section(s).add(plaque)
    if (i !== 2 && i !== 6) continue
    const t = b - 23,
      x = 15.5,
      h = 17 + (i % 3) * 3
    box(t, x, h / 2, 4.65, h, 4.65, i % 2 ? '#e5ae65' : '#edcf9d')
    for (const y of [h - 4, h - 0.2, h + 0.3]) box(t, x, y, 5.1, 0.38, 5.1, ivory)
    for (const side of [-1, 1])
      for (const u of [-1, 0, 1]) {
        box(t, x + u * 1.23, h - 2, 0.75, 2.45, 4.7, steel)
        box(t + u * 1.24, x + side * 2.32, h - 2, 0.09, 2.45, 0.76, steel)
      }
    box(t, x, h + 2.5, 5.45, 4.1, 5.45, i % 2 ? teal : red, roof)
    box(t, x, h + 5, 0.18, 1.36, 0.18, gold, column)
  }
  for (const s of [331, 815, 3275]) {
    const base = seaLevel - elevation(s),
      x = -23
    box(s, x, base + 2, 28, 18, 27, '#806658', rock)
    for (let j = 0; j < 7; j++)
      box(s, x, base + 11 + j * 3, 5 - j * 0.29, 3.05, 5 - j * 0.29, j % 2 ? red : ivory, column)
    box(s, x, base + 30.6, 5, 0.58, 5, steel, column)
    box(s, x, base + 31.8, 2.8, 2, 2.8, gold, column)
    box(s, x, base + 33.35, 4, 1.55, 4, red, roof)
  }
  for (let s = 275; s < 3600; s += 83) {
    const x = -43 - 22 * Math.sin(s) ** 2,
      y = seaLevel - elevation(s)
    box(s, x, y + 0.22, 3, 2, 10, ivory, rock)
    box(s, x, y + 5, 0.13, 10, 0.13, steel)
    for (let j = 0; j < 10; j++)
      box(
        s,
        x - 2 + j * 0.185,
        y + 1.55 + j * 0.84,
        4 - 0.37 * j,
        0.87,
        0.12,
        j === 2 ? red : ivory,
      )
  }
  for (let s = 3430; s < 3590; s += 4) {
    for (let row = 0; row < 5; row++) {
      const x = -8 - row * 1.08,
        h = 1.5 + row * 0.68
      box(s, x, h - 2, 1.24, 4, 4.4, steel)
      box(s, x, h, 1.15, 0.15, 4.3, row % 2 ? ivory : red)
      for (let i = 0; i < (low ? 2 : 4); i++) {
        const seed = Math.abs(Math.sin(s * 39 + row * 73 + i * 87) * 18739) | 0
        const t = s + i * (low ? 2 : 1) - 1.5 + 0.13 * Math.sin(seed)
        const shirt = [gold, ivory, red, teal, '#327db1', steel, '#ef6448'][seed % 7]
        const skin = ['#b47450', '#f1b584', '#814833'][seed % 3]
        const shoulder = h + 1.18 + 0.18 * Math.cos(seed)
        box(t, x, h + 0.45, 0.31, 0.85, 0.42, steel, column)
        box(t, x, shoulder - 0.21, 0.43, 0.68, 0.53, shirt, column)
        box(t, x, shoulder + 0.29, 0.31, 0.36, 0.31, skin, rock)
        box(t, x, shoulder + 0.42, 0.34, 0.14, 0.35, seed % 4 ? steel : shirt, rock)
        for (const side of [-1, 1]) {
          const hand = at(t + side * 0.44, x + 0.29, shoulder + (seed % 5 ? 0.48 : -0.31))
          beam(t, at(t + side * 0.19, x, shoulder), hand, 0.129, shirt)
          if (!low)
            box(t + side * 0.44, x + 0.29, hand.y - elevation(t), 0.15, 0.18, 0.15, skin, rock)
        }
      }
    }
  }
  // Piers and port cranes, the cliff overlook, and the elevated train
  // guideway are all placed in the road frame so they follow the bends.
  for (let s = 420; s < 630; s += 34) {
    const y = seaLevel - elevation(s)
    box(s, -27, y + 0.56, 34, 1, 3, '#71513e')
    for (let n = 0; n < 6; n++) box(s, -12 - 5 * n, y + 0.92, 0.44, 3, 0.48, ivory, column)
  }
  for (const s of [458, 526, 803]) {
    box(s, 15, 9.9, 1.4, 20, 1.4, teal)
    box(s, 9, 19, 20, 1.16, 1.36, gold)
    box(s, 15, 17.4, 3, 2.5, 3, steel)
    beam(s, at(s, 0, 18.7), at(s, 14, 22), 0.2, steel)
    beam(s, at(s, 14, 22), at(s, 18, 19), 0.2, steel)
    for (const x of [2, 2.7]) box(s, x, 15.85, 0.062, 5.2, 0.062, steel)
    box(s, 2.36, 13.2, 1.9, 0.4, 0.71, gold)
  }
  for (let s = 865; s < 1103; s += 9) {
    const rise = 6 + 9 * Math.sin(s * 0.11) ** 2
    box(s, 12, 2.3, 11, rise, 13, '#a48166', rock, 0.18)
    box(s, -11, -10, 8, 20, 12, '#886b56', rock, -0.12)
    if (s % 3 === 1) box(s, 8, 7, 3, 12, 3, '#415038', rock)
  }
  for (let s = 2304; s < 2772; s += 6) {
    for (const x of [-7.9, -4.5]) {
      beam(s, at(s, x, 9.1), at(s + 6, x, 9.1), 0.96, steel)
      beam(s, at(s, x, 9.75), at(s + 6, x, 9.75), 0.18, ivory)
    }
    box(s, -6.2, 9.42, 4.5, 0.19, 7.3, '#73787d')
    if (s % 24 === 0) {
      box(s, -7.3, -3.7, 1.34, 25, 1.55, '#8a847d')
      box(s, -6.2, 8.3, 4.8, 0.77, 1.75, ivory)
    }
  }
  for (let s = 2340; s < 2750; s += 18) {
    const h = 22 + 27 * Math.cos(s) ** 2
    const x = -26 - 6 * Math.sin(s)
    box(s, x, h * 0.5 - 9, 14, h + 18, 14, '#455968')
    for (let j = 2; j < h; j += 3.4) box(s, x, j, 14.5, 0.58, 14.52, j > h - 4 ? gold : '#96adbb')
  }
  const lamps = new T.MeshBasicMaterial({ color: 0xffe8be, toneMapped: false })
  const strip = new T.BoxGeometry(0.26, 0.12, 3.9)
  for (let s = tunnel[0] + 3; s < tunnel[1]; s += 6)
    for (const side of [-1, 1]) {
      const light = new T.Mesh(strip, lamps)
      light.position.copy(at(s, side * 3.12, 6.86))
      light.rotation.set(Math.atan(grade(s)), -heading(s), 0, 'YXZ')
      section(s).add(light)
    }
  for (const [group, bin] of batches) {
    for (const [shape, items] of bin) {
      const mesh = new T.InstancedMesh(shape, material, items.length)
      items.forEach(([matrix, c], i) => {
        mesh.setMatrixAt(i, matrix)
        mesh.setColorAt(i, new T.Color(c))
      })
      mesh.receiveShadow = true
      mesh.castShadow = !low && shape === cube
      group.add(mesh)
    }
  }
  return (s: number) => {
    for (const [center, g] of sections) g.visible = Math.abs(s - center) < (low ? 415 : 565)
  }
}
