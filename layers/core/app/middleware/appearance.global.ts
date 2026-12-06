// Public pages can be kept light whatever a person's mode (core.appearance.public-dark off). The
// colour-mode module forces a mode from the route's meta, on the server as well as in the browser,
// so the page is light from its first paint and the mode returns on leaving for a shell. Live mode
// follows core.appearance.live-dark (liveMode in shared/appearance.ts).
import { CHOSEN_KEY, liveMode } from '../../shared/appearance'

export default defineNuxtRouteMiddleware(async (to) => {
  const { data } = await usePublicSettings()
  // The server decided the starting mode before the page rendered; the browser has the cookie only after.
  const decided = import.meta.server ? useRequestEvent()?.context.appearance as 'light' | 'dark' | 'system' | undefined : undefined
  if (decided) useColorMode().preference = decided
  if (to.meta.layout === 'live') {
    const mode = liveMode({ chosen: !!useCookie(CHOSEN_KEY).value, liveDark: data.value['core.appearance.live-dark']?.value })
    if (mode) to.meta.colorMode = mode
    else Reflect.deleteProperty(to.meta, 'colorMode')
    return
  }
  const isPublic = (to.meta.layout ?? 'default') === 'default'
  if (isPublic && data.value['core.appearance.public-dark']?.value === false) to.meta.colorMode = 'light'
  else Reflect.deleteProperty(to.meta, 'colorMode')
})
