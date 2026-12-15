import { compact } from './profile'
import * as T from 'three/webgpu'
export function painted(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const surface = document.createElement('canvas')
  surface.width = w
  surface.height = h
  draw(surface.getContext('2d')!)
  const map = new T.CanvasTexture(surface)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}
export function softSpot(color: string) {
  return painted(128, 128, (g) => {
    const f = g.createRadialGradient(64, 64, 0, 64, 64, 64)
    f.addColorStop(0, color + 'ff')
    f.addColorStop(0.24, color + '92')
    f.addColorStop(0.58, color + '2d')
    f.addColorStop(1, color + '00')
    g.fillStyle = f
    g.fillRect(0, 0, 128, 128)
  })
}
export const shadow = softSpot('#000000')
export const redLight = softSpot('#ff1907')
export const yellowLight = softSpot('#ffab41')
export function light(parent: T.Object3D, tex: T.Texture, w: number, h: number, opacity: number) {
  const obj = new T.Sprite(
    new T.SpriteMaterial({
      map: tex,
      blending: T.AdditiveBlending,
      depthWrite: false,
      transparent: true,
      opacity,
      toneMapped: false,
    }),
  )
  obj.scale.set(w, h, 1)
  parent.add(obj)
  return obj
}
export function decal(
  parent: T.Object3D,
  map: T.Texture,
  w: number,
  h: number,
  opacity: number,
  add = false,
) {
  const obj = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      opacity,
      blending: add ? T.AdditiveBlending : T.NormalBlending,
      toneMapped: false,
    }),
  )
  obj.rotation.x = -Math.PI / 2
  parent.add(obj)
  return obj
}
export function label(text: string, fg: string, bg: string, aspect = 4) {
  const size = compact ? 128 : 256
  return painted(size * aspect, size, (g) => {
    if (compact) g.scale(0.5, 0.5)
    g.fillStyle = bg
    g.fillRect(0, 0, 256 * aspect, 256)
    g.fillStyle = fg
    g.font = 'italic 800 185px "Barlow Condensed",sans-serif'
    g.textAlign = 'center'
    g.fillText(text, 128 * aspect, 191, 256 * aspect * 0.92)
  })
}
