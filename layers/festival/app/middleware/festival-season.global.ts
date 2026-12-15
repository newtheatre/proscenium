// A season's public page goes to its festival's home while the festival is announced or archived
// (spec part 6, question 1). A draft festival, or none, leaves the season's page as it is.
const SEASON_PAGE = /^\/seasons\/([^/]+)\/?$/

export default defineNuxtRouteMiddleware(async (to) => {
  const slug = SEASON_PAGE.exec(to.path)?.[1]
  if (!slug) return
  const found = await useNuxtApp().$api<{ state: string }>(`/api/festival/public/${encodeURIComponent(slug)}`).catch(() => null)
  if (found && found.state !== 'draft') return navigateTo(`/festival/${encodeURIComponent(slug)}`, { replace: true, redirectCode: 302 })
})
