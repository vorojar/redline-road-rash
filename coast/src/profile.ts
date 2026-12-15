import { graphics } from './boot'
const profile = graphics(
  navigator.userAgent,
  matchMedia('(pointer:coarse)').matches,
  location.search,
)
export const compact = profile.mobile
export const webGL = profile.gl
