// Screen 11 (PP-23): the planning spaces, their board order (dragged or moved from the keyboard and
// the row's menu) and taking a space off the board or putting it back.
import type { PlanningSpace, PlanningSpaces } from '../../shared/spaces'

export async function useSpaceSetUp() {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const toast = useToast()
  const { toRefusal } = useRefusal()
  const answer = await useAPI<PlanningSpaces>('/api/programme-planning/spaces', { key: 'programme-planning:spaces' })
  const { data, refresh } = answer
  const onBoard = computed(() => (data.value?.spaces ?? []).filter(s => s.onBoard))
  const offBoard = computed(() => (data.value?.spaces ?? []).filter(s => !s.onBoard))
  const moved = ref('')

  async function send(fn: () => Promise<unknown>, done?: string): Promise<boolean> {
    try {
      await fn()
      if (done) toast.add({ title: done, color: 'success' })
      return true
    }
    catch (e) {
      toast.add({ title: toRefusal(e).reason, color: 'error' })
      await refresh()
      return false
    }
  }

  async function place(from: number, to: number): Promise<void> {
    const list = [...onBoard.value]
    if (to < 0 || to >= list.length || from === to) return
    const [s] = list.splice(from, 1)
    list.splice(to, 0, s!)
    if (data.value) data.value = { ...data.value, spaces: [...list, ...offBoard.value] }
    const ok = await send(() => $api('/api/programme-planning/spaces/order', { method: 'PUT', body: { spaceIds: list.map(x => x.id) } }))
    if (ok) moved.value = t('programme-planning.spaces.moved', { name: s!.name, place: to + 1, count: list.length })
  }

  // Left and right move a space as well as up and down, since the board lays them out across.
  async function onHandleKey(event: KeyboardEvent, index: number): Promise<void> {
    const by = ({ ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 } as Record<string, number>)[event.key]
    if (!by) return
    event.preventDefault()
    const handle = `[data-drag-handle="${onBoard.value[index]!.id}"]`
    await place(index, index + by)
    await nextTick()
    document.querySelector<HTMLElement>(handle)?.focus()
  }

  async function setOnBoard(space: PlanningSpace, value: boolean): Promise<void> {
    const done = t(value ? 'programme-planning.spaces.put-on-done' : 'programme-planning.spaces.take-off-done', { name: space.name })
    if (await send(() => $api(`/api/programme-planning/spaces/${space.id}` as string, { method: 'PATCH', body: { onBoard: value } }), done)) await refresh()
  }

  return { ...answer, onBoard, offBoard, moved, place, onHandleKey, setOnBoard }
}
