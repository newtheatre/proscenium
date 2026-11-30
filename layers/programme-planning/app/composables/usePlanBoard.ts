// The board's writes (PP-04, PP-07, PP-12): each sent with the version the board loaded (P8), said in a toast,
// and the board read again. A stale board is reloaded at once, as the refusal says.
interface Named { id: string, title: string }
export type Decision = 'accept' | 'decline' | 'withdraw'

export function usePlanBoard(planId: () => string | undefined, version: () => number | undefined, reload: () => Promise<unknown>) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const toast = useToast()
  const { toRefusal } = useRefusal()

  async function send(path: string, method: 'POST' | 'PATCH' | 'DELETE', body: Record<string, unknown>, done: string): Promise<boolean> {
    try {
      await $api(`/api/programme-planning/plans/${planId()}${path}` as string, { method, body: { ...body, version: version() } })
      toast.add({ title: done, color: 'success' })
      return true
    }
    catch (e) {
      const refusal = toRefusal(e)
      toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
      return false
    }
    finally {
      await reload()
    }
  }

  const decide = (entry: Named, decision: Decision) => send(`/entries/${entry.id}/${decision}`, 'POST', {}, t(`programme-planning.decide.done.${decision}`, { title: entry.title }))
  const remove = (placement: Named) => send(`/placements/${placement.id}`, 'DELETE', {}, t('programme-planning.placement.removed', { title: placement.title }))
  const rubOut = (pencil: Named) => send(`/pencils/${pencil.id}`, 'DELETE', {}, t('programme-planning.pencil.removed', { title: pencil.title }))

  const leave = (act: { itemId: string, title: string }) => send(`/line-ups/${act.itemId}`, 'DELETE', {}, t('programme-planning.line-up.removed', { title: act.title }))

  return { send, decide, remove, rubOut, leave }
}
