import * as T from 'three/webgpu'
import { climate, shelter } from './climate'
import { at } from './road'

export function lighting(
  scene: T.Scene,
  sun: T.DirectionalLight,
  sky: T.HemisphereLight,
  low: boolean,
) {
  const count = low ? 490 : 1200
  const geo = new T.BufferGeometry()
  const pos = new T.BufferAttribute(new Float32Array(count * 6), 3)
  geo.setAttribute('position', pos)
  const drops = new T.LineSegments(
    geo,
    new T.LineBasicMaterial({ color: 0xcfe6ff, transparent: true, depthWrite: false }),
  )
  drops.frustumCulled = false
  const lamp = new T.PointLight(0xffe4b2, 0, 16, 1.65)
  const rim = new T.DirectionalLight(0xffb265, 1.2)
  scene.add(drops, lamp, rim, rim.target)
  const fog = scene.fog as T.FogExp2
  const blue = new T.Color(0x9bc7e1),
    storm = new T.Color(0x8796a5),
    midnight = new T.Color(0x172642)
  const sunDay = new T.Color(0xfffae9),
    sunCloud = new T.Color(0xd7edff)
  const tint = new T.Color()
  const span = (n: number) => n - 32 * Math.floor(n / 32 + 0.5)
  return (s: number, camera: T.Camera, time: number, mode: number, elapsed: number) => {
    const { day, cloud, rain, night, wet } = climate(mode, elapsed)
    const cover = shelter(s)
    const factor = 1 - cover * 0.78
    sun.intensity = (2.65 + day * 0.62) * (1 - cloud * 0.84) * (1 - night * 0.89) * factor
    sun.color.setHex(0xffdca6).lerp(sunDay, day).lerp(sunCloud, cloud).lerp(blue, night)
    sun.position.copy(sun.target.position).add(new T.Vector3(-31, 24 + day * 48, -49 + day * 23))
    sky.color.setHex(0xfff1eb).lerp(sunCloud, day).lerp(blue, cloud).lerp(blue, night)
    sky.intensity = (1.15 + cloud * 0.6 - day * 0.12) * (1 - night * 0.65) * (1 - cover * 0.49)
    scene.environmentIntensity = (1.19 - cloud * 0.19 - night * 0.73) * (1 - cover * 0.54)
    scene.backgroundIntensity = 1 - night * 0.93 - cloud * 0.4
    fog.color.setHex(0xe4beb0).lerp(blue, day).lerp(storm, cloud).lerp(midnight, night)
    fog.density = 0.0043 + cloud * 0.0034 + rain * 0.004 + night * 0.002
    rim.target.position.copy(at(s))
    rim.position.copy(at(s + 5, 4, 3))
    rim.color.setHex(0xffae66).lerp(sunDay, day).lerp(blue, cloud).lerp(blue, night)
    rim.intensity = (1.08 - day * 0.61 - cloud * 0.62) * (1 - cover * 0.7)
    lamp.position.copy(at(s + 4, 0, 1.95))
    lamp.intensity = night * 19 + cover * 17 + rain * 7
    drops.visible = rain > 0.01 && cover < 0.99
    if (drops.visible) {
      const eye = camera.position
      drops.material.opacity = 0.31 * rain * (1 - cover)
      for (let i = 0; i < count; i++) {
        const x = eye.x + span(i * 21.419 + time * 2.1 - eye.x)
        const y = eye.y + span(i * 7.7653 - time * (19 + (i % 5))) * 0.5
        const z = eye.z + span(i * 3.019 + time - eye.z)
        pos.setXYZ(i * 2, x, y, z)
        pos.setXYZ(i * 2 + 1, x - 0.033, y + 0.25 + (i % 4) * 0.04, z - 0.015)
      }
      pos.needsUpdate = true
    }
    tint
      .setRGB(1, 1, 1)
      .lerp(new T.Color(0.72, 1.16, 1.49), day)
      .lerp(new T.Color(0.45, 0.56, 0.69), cloud)
      .lerp(new T.Color(0.045, 0.095, 0.22), night)
    return {
      tint,
      grey: 0.68 * day + 0.87 * cloud + 0.86 * night,
      wet: wet * (1 - cover),
      light: night + cover + rain * 0.4,
    }
  }
}
