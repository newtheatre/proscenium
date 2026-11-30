// The Tasks tab's state (S2, S16; PD-14, PD-15): the views, the search, the Filters, and ticking with Undo.
import type { TaskPage, TaskRow } from '../../shared/productions'

export type TaskView = 'open' | 'mine' | 'milestones' | 'done'
export type TaskDue = 'overdue' | 'week' | 'undated'

/** Who a task is owned by, as the owner filter keys it: a position, or a person by name. */
export const ownerKey = (x: TaskRow) => x.ownerPositionId ? `position:${x.ownerPositionId}` : x.ownerAccountId ? `account:${x.ownerAccountId}` : null

export async function useTaskList(productionId: () => string) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const { offer } = useUndo()
  const toast = useToast()
  const { data, status, error, refresh } = await useAPI<TaskPage>(() => `/api/productions/${encodeURIComponent(productionId())}/tasks`, { key: `productions:tasks:${productionId()}` })
  const view = ref<TaskView>('open')
  const search = ref('')
  const filters = reactive({ department: undefined as string | undefined, owner: undefined as string | undefined, due: undefined as TaskDue | undefined })
  const filtersOn = computed(() => Object.values(filters).filter(Boolean).length)
  const clearFilters = () => Object.assign(filters, { department: undefined, owner: undefined, due: undefined })
  const DUE: Record<TaskDue, (x: TaskRow) => boolean> = {
    overdue: x => x.state === 'open' && !!x.dueOn && x.dueOn < (data.value?.today ?? ''),
    week: x => !!x.dueOn && x.dueOn >= (data.value?.today ?? '') && x.dueOn <= (data.value?.weekEnds ?? ''),
    undated: x => !x.dueOn,
  }
  const filtered = (x: TaskRow) => (!filters.department || x.departmentTermId === filters.department)
    && (!filters.owner || ownerKey(x) === filters.owner) && (!filters.due || DUE[filters.due](x))

  const matches = (x: TaskRow) => {
    const q = search.value.trim().toLowerCase()
    return !q || [x.title, x.detail, x.ownerName, x.ownerPositionName].some(v => v?.toLowerCase().includes(q))
  }
  const IN_VIEW: Record<TaskView, (x: TaskRow) => boolean> = {
    open: x => x.state === 'open',
    mine: x => x.state === 'open' && x.mine,
    milestones: x => x.kind === 'milestone',
    done: x => x.state !== 'open',
  }
  const tasks = computed(() => (data.value?.tasks ?? []).filter(x => IN_VIEW[view.value](x) && matches(x) && filtered(x)))
  const counts = computed(() => Object.fromEntries((Object.keys(IN_VIEW) as TaskView[]).map(v => [v, (data.value?.tasks ?? []).filter(IN_VIEW[v]).length])) as Record<TaskView, number>)

  const tick = (x: TaskRow, to: 'done' | 'open') => $api(`/api/productions/${encodeURIComponent(productionId())}/tasks/${x.id}/tick` as string, { method: 'POST', body: { to } })
  async function toggle(x: TaskRow) {
    try {
      if (x.state === 'open') {
        await tick(x, 'done')
        offer(t('productions.tasks.done-toast', { title: x.title }), async () => {
          await tick(x, 'open')
          await refresh()
        })
      }
      else {
        await tick(x, 'open')
        toast.add({ title: t('productions.tasks.reopened', { title: x.title }), color: 'neutral' })
      }
    }
    catch (e) {
      const r = toRefusal(e)
      toast.add({ title: r.reason, description: r.remedy, color: 'error' })
    }
    await refresh()
  }
  return { data, status, error, refresh, view, search, filters, filtersOn, clearFilters, tasks, counts, toggle }
}
