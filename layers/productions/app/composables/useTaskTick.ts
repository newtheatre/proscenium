// Ticking a task off, or back on, with Undo (PD-14): shared by the Tasks tab and the my-tasks lists.
import type { TaskRow } from '../../shared/productions'

export function useTaskTick(refresh: () => Promise<unknown>) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const { offer } = useUndo()
  const toast = useToast()
  const tick = (productionId: string, x: TaskRow, to: 'done' | 'open') =>
    $api(`/api/productions/${encodeURIComponent(productionId)}/tasks/${x.id}/tick` as string, { method: 'POST', body: { to } })
  async function toggle(productionId: string, x: TaskRow) {
    try {
      if (x.state === 'open') {
        await tick(productionId, x, 'done')
        offer(t('productions.tasks.done-toast', { title: x.title }), async () => {
          await tick(productionId, x, 'open')
          await refresh()
        })
      }
      else {
        await tick(productionId, x, 'open')
        toast.add({ title: t('productions.tasks.reopened', { title: x.title }), color: 'neutral' })
      }
    }
    catch (e) {
      const r = toRefusal(e)
      toast.add({ title: r.reason, description: r.remedy, color: 'error' })
    }
    await refresh()
  }
  return { toggle }
}
