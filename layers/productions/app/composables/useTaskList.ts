// The Tasks tab's state (S2, S16; PD-14, PD-15): the views, the search, the Filters, and ticking with Undo.
import type { TaskPage, TaskRow } from '../../shared/productions'
import { useTaskTick } from './useTaskTick'

export type TaskView = 'open' | 'mine' | 'milestones' | 'done'
export const DUES = ['overdue', 'week', 'undated'] as const
export type TaskDue = typeof DUES[number]

/** Who a task is owned by, as the owner filter keys it: a position, or a person by name. */
export const ownerKey = (x: TaskRow) => x.ownerPositionId ? `position:${x.ownerPositionId}` : x.ownerAccountId ? `account:${x.ownerAccountId}` : null

export async function useTaskList(productionId: () => string) {
  // Before the await: the Nuxt instance is only to hand until then.
  const { toggle: tickIn } = useTaskTick(() => refresh())
  // PD-48: the address may name a due filter (the overdue home card opens a production's tasks on `?due=overdue`).
  const asked = DUES.find(d => d === useRoute().query.due)
  const { data, status, error, refresh } = await useAPI<TaskPage>(() => `/api/productions/${encodeURIComponent(productionId())}/tasks`, { key: `productions:tasks:${productionId()}` })
  // Somebody who works tasks but does not run the production starts on their own.
  const view = ref<TaskView>(!asked && data.value && !data.value.canManage && data.value.tasks.some(x => x.state === 'open' && x.mine) ? 'mine' : 'open')
  const search = ref('')
  const filters = reactive({ department: undefined as string | undefined, owner: undefined as string | undefined, due: asked })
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

  const toggle = (x: TaskRow) => tickIn(productionId(), x)
  return { data, status, error, refresh, view, search, filters, filtersOn, clearFilters, tasks, counts, toggle }
}
