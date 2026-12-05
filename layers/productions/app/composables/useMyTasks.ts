// The signed-in person's open tasks across the productions given (S13, S14), soonest first, each with
// its production, ticked with Undo as on the Tasks tab.
import type { TaskPage, TaskRow } from '../../shared/productions'
import { useTaskTick } from './useTaskTick'

export interface MyTaskProduction { id: string, title: string, slug: string }
export interface MyTask { task: TaskRow, production: MyTaskProduction, overdue: boolean }

export async function useMyTasks(productions: () => MyTaskProduction[], key: string) {
  const { $api } = useNuxtApp()
  // Before the await: the Nuxt instance is only to hand until then.
  const { toggle } = useTaskTick(() => refresh())
  const { data, status, error, refresh } = await useAsyncData(`productions:my-tasks:${key}`, async () => {
    const pages = await Promise.all(productions().map(p =>
      $api<TaskPage>(`/api/productions/${encodeURIComponent(p.id)}/tasks` as string).then(page => ({ p, page })).catch(() => null)))
    return pages.flatMap(found => found
      ? found.page.tasks.filter(x => x.state === 'open' && x.mine).map(task => ({ task, production: found.p, overdue: !!task.dueOn && task.dueOn < found.page.today }))
      : [])
      .sort((a, b) => (a.task.dueOn ?? '9999').localeCompare(b.task.dueOn ?? '9999'))
  }, { watch: [() => productions().map(p => p.id).join()], default: () => [] as MyTask[] })
  return { tasks: data, status, error, refresh, tick: (x: MyTask) => toggle(x.production.id, x.task) }
}
