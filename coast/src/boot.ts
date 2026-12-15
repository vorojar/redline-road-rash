export function graphics(ua: string, coarse: boolean, search: string) {
  const query = new URLSearchParams(search)
  // Some Android Vulkan drivers accept a device, then lose it on the first
  // imported image. A successful requestAdapter() does not rule this out.
  const mobile = coarse || query.has('touch') || /Android|iPhone|iPad|iPod/i.test(ua)
  return { mobile, gl: mobile || query.has('gl') }
}
export function retryURL(href: string) {
  const url = new URL(href)
  if (url.searchParams.has('gl')) return null
  url.searchParams.set('gl', '1')
  return url
}

export function assetPath(file: string, mobile: boolean) {
  if (mobile && file !== 'sedan.glb')
    return './art/mobile/' + file.replace(/\.jpg$/, '.webp') + '?v=1'
  return './art/' + file + (file === 'rider.glb' ? '?v=7' : file.endsWith('.glb') ? '?v=5' : '')
}
