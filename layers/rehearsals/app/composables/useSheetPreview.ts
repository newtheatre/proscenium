// P5: what a call sheet would publish and send for the chosen days and note, and one person's message,
// asked again after each pause in typing. Nothing is issued.
import { watchDebounced } from '@vueuse/core'
import type { SheetPreview } from '../../shared/calls'

export function useSheetPreview(o: { productionId: () => string, open: () => boolean, form: { covers: { start: string, end: string }, message: string } }) {
  const { $api } = useNuxtApp()
  const preview = ref<SheetPreview | null>(null)
  const ask = computed(() => {
    const { start, end } = o.form.covers
    if (!o.open() || !start || !end || end < start) return null
    return { coversFrom: start, coversTo: end, ...(o.form.message.trim() ? { message: o.form.message.trim() } : {}) }
  })
  watchDebounced(ask, async (query) => {
    if (!query) {
      preview.value = null
      return
    }
    try { preview.value = await $api<SheetPreview>(`/api/rehearsals/productions/${encodeURIComponent(o.productionId())}/sheets/preview`, { query }) }
    catch { preview.value = null }
  }, { debounce: 400, immediate: true }) // not-policy: a pause in typing
  return { preview }
}
