import { TextureLoader } from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { assetPath } from './boot'

export class Assets {
  private models = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  private images = new TextureLoader()
  private cache: Promise<Cache | undefined>
  private mobile: boolean
  private total = 0
  private done = 0
  private progress: (done: number, total: number) => void
  constructor(mobile: boolean, progress: (done: number, total: number) => void) {
    this.mobile = mobile
    this.progress = progress
    this.cache =
      mobile && window.isSecureContext && 'caches' in window
        ? caches.open('redline-mobile-art-1').catch(() => undefined)
        : Promise.resolve(undefined)
  }
  // Cache only successfully decoded, versioned art. A storage quota failure
  // must never prevent a race, even in a private browser window.
  private async load<T>(file: string, decode: (bytes: Blob) => Promise<T>): Promise<T> {
    this.total++
    const url = assetPath(file, this.mobile)
    const cache = await this.cache
    const cached = await cache?.match(url).catch(() => undefined)
    for (let attempt = 0; ; attempt++) {
      const controller = new AbortController()
      const timer = window.setTimeout(() => controller.abort(), 18000)
      try {
        const hit = attempt === 0 && cached
        const response =
          hit ||
          (await fetch(url, { signal: controller.signal, cache: attempt ? 'reload' : 'default' }))
        if (!response.ok) throw new Error(file + ' HTTP ' + response.status)
        const bytes = await response.blob()
        const value = await decode(bytes)
        if (!hit && cache) void cache.put(url, new Response(bytes)).catch(() => undefined)
        this.progress(++this.done, this.total)
        return value
      } catch (error) {
        if (attempt > 0) throw new Error('Could not load ' + file, { cause: error })
      } finally {
        window.clearTimeout(timer)
      }
    }
  }
  model(name: string) {
    return this.load(
      name + '.glb',
      async (blob) => (await this.models.parseAsync(await blob.arrayBuffer(), '')).scene,
    )
  }
  texture(file: string) {
    return this.load(file, async (blob) => {
      const src = URL.createObjectURL(blob)
      try {
        return await this.images.loadAsync(src)
      } finally {
        URL.revokeObjectURL(src)
      }
    })
  }
}
