// The time a page was drawn at, for choosing which dates are still to come. Hydration reads the
// server's, so the browser draws the same dates; a later navigation takes the time afresh.
export function useRenderedNow() {
  const nuxtApp = useNuxtApp()
  const now = useState('public-site:rendered-now', () => Date.now())
  if (import.meta.client && !nuxtApp.isHydrating) now.value = Date.now()
  return now
}
