// P8: the board reads again when someone else changes the plan. It listens in the plan's own room with
// a pass the server gives to whoever may view the plan, and asks for a new pass once one lapses.
const SETTLE = 400 // not-policy: news that arrives together is read once

export function useBoardLive(planId: () => string | undefined, reload: () => Promise<unknown>) {
  const { $api } = useNuxtApp()
  const grant = ref<string | null>(null)
  async function pass() {
    const id = planId()
    grant.value = id ? (await $api<{ grant: string | null }>(`/api/programme-planning/plans/${id}/board/live`).catch(() => ({ grant: null }))).grant : null
  }
  let waiting: ReturnType<typeof setTimeout> | null = null
  const { connected, refused } = useRealtime('programme-planning.board', (data) => {
    // A message after a gap (data null) may mean news was missed, so it reads again too.
    if (waiting || data === undefined) return
    waiting = setTimeout(() => {
      waiting = null
      void reload()
    }, SETTLE)
  }, { grant })
  onMounted(pass)
  watch(planId, pass)
  watch(refused, (now) => { if (now) void pass() })
  onBeforeUnmount(() => { if (waiting) clearTimeout(waiting) })
  return { connected }
}
