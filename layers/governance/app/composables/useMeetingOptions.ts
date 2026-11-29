// The choices a meeting's forms offer for one body: its live posts and the theatre's spaces, fetched
// when the form opens; `path` is also the person picker's search for that body.
import type { Ref } from 'vue'

export function useMeetingOptions(bodyId: () => string, open: Ref<boolean>) {
  const path = computed(() => `/api/governance/meetings/options?bodyId=${encodeURIComponent(bodyId())}`)
  const { data } = useAPI<{ posts: { id: string, name: string }[], spaces: { id: string, label: string }[] }>(() => path.value, { key: 'governance:meeting-options', immediate: false, watch: [open] })
  const postItems = computed(() => (data.value?.posts ?? []).map(p => ({ value: p.id, label: p.name })))
  const spaceItems = computed(() => (data.value?.spaces ?? []).map(s => ({ value: s.id, label: s.label })))
  return { path, postItems, spaceItems }
}
