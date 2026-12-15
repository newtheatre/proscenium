// The choices a meeting's forms offer for one body: its live posts and the theatre's spaces, fetched
// each time a form opens; `path` is also the person picker's search for that body.
import type { Ref } from 'vue'

interface MeetingOptions { posts: { id: string, name: string }[], spaces: { id: string, label: string }[] }

export function useMeetingOptions(bodyId: () => string, open: Ref<boolean>) {
  const { $api } = useNuxtApp()
  const path = computed(() => `/api/governance/meetings/options?bodyId=${encodeURIComponent(bodyId())}`)
  // Each form keeps its own copy: a shared fetch key let only the first form on a page refetch.
  const data = shallowRef<MeetingOptions | null>(null)
  watch([open, path], async ([isOpen, url]) => {
    if (!isOpen) return
    if (!bodyId()) {
      data.value = null
      return
    }
    try { data.value = await $api<MeetingOptions>(url) }
    catch { data.value = null }
  }, { immediate: true })
  const postItems = computed(() => (data.value?.posts ?? []).map(p => ({ value: p.id, label: p.name })))
  const spaceItems = computed(() => (data.value?.spaces ?? []).map(s => ({ value: s.id, label: s.label })))
  return { path, postItems, spaceItems }
}
