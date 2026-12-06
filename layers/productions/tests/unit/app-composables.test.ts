// The Tasks tab, the show report and the live report's queue, with Nuxt's auto-imports stood in for.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { reactive, ref } from 'vue'
import { stubApp } from '../../../../tests/unit/app-stubs'
import type { TaskPage, TaskRow } from '../../shared/productions'
import type { ShowReportView } from '../../shared/show-reports'
import { useTaskList } from '../../app/composables/useTaskList'
import { useMyTasks } from '../../app/composables/useMyTasks'
import { useShowReport } from '../../app/composables/useShowReport'
import { useLiveShowReport } from '../../app/composables/useLiveShowReport'
import { ruleChoices, ruleLabel } from '../../app/utils/taskRules'
import { licenceBody, licenceForm } from '../../app/utils/licenceForm'
import type { LicenceRow } from '../../shared/rights'

afterEach(() => vi.unstubAllGlobals())

const task = (id: string, over: Partial<TaskRow> = {}) => ({ id, kind: 'task', title: id, detail: null, ownerName: null, ownerPositionName: null, state: 'open', mine: false, ...over }) as TaskRow
const t = (key: string, values?: Record<string, unknown>) => values ? `${key} ${JSON.stringify(values)}` : key

// The Tasks tab keeps its view in the address: a route the router's replace writes straight back to.
function stubTasks<T>(initial: T, answer: Parameters<typeof stubApp>[1] = {}, query: Record<string, string> = {}) {
  const app = stubApp(initial, answer)
  const route = reactive({ query: { ...query } as Record<string, string | undefined> })
  vi.stubGlobal('useRoute', () => route)
  vi.stubGlobal('useRouter', () => ({ replace: ({ query: next }: { query: Record<string, string | undefined> }) => {
    route.query = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined))
  } }))
  return { ...app, route }
}

describe('useTaskList', () => {
  const page = { tasks: [task('poster', { kind: 'milestone' }), task('lights', { mine: true, ownerName: 'Ada' }), task('flyers', { state: 'done' })] } as TaskPage

  it('filters by view and search and counts each view', async () => {
    stubTasks({ ...page, canManage: true })
    const list = await useTaskList(() => 'prd_1')
    expect(list.view.value).toBe('open')
    expect(list.tasks.value.map(x => x.id)).toEqual(['poster', 'lights'])
    expect(list.counts.value).toEqual({ open: 2, mine: 1, milestones: 1, done: 1 })
    list.view.value = 'mine'
    expect(list.tasks.value.map(x => x.id)).toEqual(['lights'])
    list.view.value = 'milestones'
    expect(list.tasks.value.map(x => x.id)).toEqual(['poster'])
    list.view.value = 'done'
    expect(list.tasks.value.map(x => x.id)).toEqual(['flyers'])
    list.view.value = 'open'
    list.search.value = ' ada '
    expect(list.tasks.value.map(x => x.id)).toEqual(['lights'])
  })

  it('starts somebody who works tasks but does not run the production on their own', async () => {
    stubTasks({ ...page, canManage: false })
    expect((await useTaskList(() => 'prd_1')).view.value).toBe('mine')
    stubTasks({ tasks: [task('poster')], canManage: false } as TaskPage)
    expect((await useTaskList(() => 'prd_1')).view.value).toBe('open')
  })

  it('opens on the due filter the address names, among all open tasks (PD-48)', async () => {
    const late = { today: '2027-03-01', tasks: [task('late', { dueOn: '2027-02-27', mine: true }), task('soon', { dueOn: '2027-03-05' })], canManage: false } as unknown as TaskPage
    stubTasks(late, {}, { due: 'overdue' })
    const list = await useTaskList(() => 'prd_1')
    expect([list.view.value, list.filters.due, list.tasks.value.map(x => x.id)]).toEqual(['open', 'overdue', ['late']])
    stubTasks(late, {}, { due: 'someday' })
    expect((await useTaskList(() => 'prd_1')).filters.due).toBeUndefined()
  })

  it('filters by department, owner and due, counts the filters on and clears them (PD-14)', async () => {
    stubTasks({
      today: '2027-03-01',
      weekEnds: '2027-03-08',
      tasks: [
        task('poster', { departmentTermId: 'trm_marketing', ownerPositionId: 'pos_1', ownerPositionName: 'Publicity', dueOn: '2027-02-27' }),
        task('lights', { departmentTermId: 'trm_lx', ownerAccountId: 'acc_ada', ownerName: 'Ada', dueOn: '2027-03-05' }),
        task('flyers', { departmentTermId: 'trm_marketing', ownerPositionId: 'pos_1', ownerPositionName: 'Publicity', dueOn: '2027-04-01' }),
        task('props', {}),
      ],
    } as unknown as TaskPage)
    const list = await useTaskList(() => 'prd_1')
    list.filters.department = 'trm_marketing'
    expect(list.tasks.value.map(x => x.id)).toEqual(['poster', 'flyers'])
    list.filters.due = 'overdue'
    expect(list.tasks.value.map(x => x.id)).toEqual(['poster'])
    expect(list.filtersOn.value).toBe(2)
    list.clearFilters()
    list.filters.owner = 'account:acc_ada'
    expect(list.tasks.value.map(x => x.id)).toEqual(['lights'])
    list.filters.owner = undefined
    list.filters.due = 'week'
    expect(list.tasks.value.map(x => x.id)).toEqual(['lights'])
    list.filters.due = 'undated'
    expect(list.tasks.value.map(x => x.id)).toEqual(['props'])
    expect(list.filtersOn.value).toBe(1)
  })

  it('keeps the view, the search and the filters in the address, leaving the starting view out', async () => {
    const { route } = stubTasks({ ...page, canManage: false }, {}, { tab: 'tasks' })
    const list = await useTaskList(() => 'prd_1')
    expect(list.view.value).toBe('mine')
    list.view.value = 'done'
    list.search.value = 'fly'
    list.filters.owner = 'account:acc_ada'
    expect(route.query).toEqual({ tab: 'tasks', view: 'done', q: 'fly', owner: 'account:acc_ada' })
    list.view.value = 'mine'
    list.search.value = ''
    list.clearFilters()
    expect(route.query).toEqual({ tab: 'tasks' })
    stubTasks({ ...page, canManage: false }, {}, { view: 'milestones', q: 'post', department: 'trm_x' })
    const shared = await useTaskList(() => 'prd_1')
    expect([shared.view.value, shared.search.value, shared.filters.department, shared.filtersOn.value]).toEqual(['milestones', 'post', 'trm_x', 1])
    stubTasks({ ...page, canManage: true }, {}, { view: 'sideways' })
    expect((await useTaskList(() => 'prd_1')).view.value).toBe('open')
  })

  it('ticks a task done with an Undo that reopens it, reopens a done one, and says a refusal', async () => {
    const app = stubTasks(page, { fail: path => path.includes('/flyers/') ? { reason: 'No', remedy: 'Ask' } : undefined })
    const list = await useTaskList(() => 'prd_1')
    await list.toggle(page.tasks[0]!)
    expect(app.calls.at(-1)).toMatchObject({ path: '/api/productions/prd_1/tasks/poster/tick', options: { body: { to: 'done' } } })
    await app.offers[0]!.undo()
    expect(app.calls.at(-1)?.options?.body).toEqual({ to: 'open' })
    await list.toggle(task('lights', { state: 'done' }))
    expect(app.toasts.at(-1)?.title).toContain('productions.tasks.reopened')
    await list.toggle(page.tasks[2]!)
    expect(app.toasts.at(-1)).toMatchObject({ title: 'No', description: 'Ask', color: 'error' })
    expect(app.refreshes.count).toBe(4)
  })
})

describe('useMyTasks', () => {
  it('gathers my open tasks across productions, soonest first, flags the overdue and ticks in the right production (S13)', async () => {
    const pages: Record<string, unknown> = {
      '/api/productions/prd_a/tasks': { today: '2027-03-01', tasks: [task('set', { mine: true, dueOn: '2027-03-09' }), task('other', { dueOn: '2027-02-01' }), task('old', { mine: true, state: 'done' })] },
      '/api/productions/prd_b/tasks': { today: '2027-03-01', tasks: [task('poster', { mine: true, dueOn: '2027-02-20' }), task('undated', { mine: true })] },
    }
    const app = stubApp({}, { reply: path => pages[path], fail: path => path.includes('prd_gone') ? { reason: 'Gone' } : undefined })
    vi.stubGlobal('useAsyncData', async (_key: string, load: () => Promise<unknown>) => ({ data: ref(await load()), status: ref('success'), error: ref(null), refresh: async () => {} }))
    const productions = [{ id: 'prd_a', title: 'A', slug: 'a' }, { id: 'prd_b', title: 'B', slug: 'b' }, { id: 'prd_gone', title: 'C', slug: 'c' }]
    const mine = await useMyTasks(() => productions, 'test')
    expect(mine.tasks.value.map(x => [x.task.id, x.production.id, x.overdue])).toEqual([['poster', 'prd_b', true], ['set', 'prd_a', false], ['undated', 'prd_b', false]])
    await mine.tick(mine.tasks.value[1]!)
    expect(app.calls.at(-1)).toMatchObject({ path: '/api/productions/prd_a/tasks/set/tick', options: { body: { to: 'done' } } })
  })
})

describe('useShowReport', () => {
  it('sends each write, says it worked or why not, and keys a POST', async () => {
    const app = stubApp({} as ShowReportView, { fail: path => path.endsWith('/distribute') ? { reason: 'Not yet' } : undefined })
    const report = await useShowReport('prf_1')
    expect(await report.submit(120)).toBe(true)
    expect(app.calls[0]).toMatchObject({ path: '/api/productions/performances/prf_1/show-report/submit', options: { method: 'POST', body: { houseCount: 120 } } })
    expect(app.calls[0]!.options?.headers?.['idempotency-key']).toBeTruthy()
    expect(await report.send('/notes/n1', 'PATCH', { body: 'x' })).toBe(true)
    expect(app.calls[1]!.options?.headers).toBeUndefined()
    expect(await report.distribute()).toBe(false)
    expect(app.toasts.map(x => x.color)).toEqual(['success', 'error'])
    expect(report.busy.value).toBe(false)
  })
})

describe('useLiveShowReport', () => {
  it('queues taps and notes, sends them in order, and drops one the server refuses', async () => {
    let send: (items: unknown[]) => Promise<void> = async () => {}
    const pending = ref<unknown[]>([])
    vi.stubGlobal('useLiveQueue', (_key: string, sender: typeof send) => {
      send = sender
      return { pending, add: (item: unknown) => pending.value.push(item) }
    })
    const app = stubApp({ timings: [{ id: 't1', kind: 'half', act: null, at: 5, source: 'typed' }] } as unknown as ShowReportView, {
      fail: path => path.endsWith('/notes') ? { reason: 'Too long', status: 422 } : undefined,
    })
    const live = await useLiveShowReport('prf_1')
    live.tap('act-up', 1)
    live.tap('act-down')
    live.note({ departmentTermId: null, body: 'Hello', action: false })
    expect(live.timings.value.map(x => [x.kind, x.waiting])).toEqual([['half', false], ['act-up', true], ['act-down', true]])
    expect(live.notes.value).toHaveLength(1)
    await send(pending.value)
    expect(app.calls.map(c => c.path.split('/').pop())).toEqual(['timings', 'timings', 'notes'])
    expect(app.toasts).toEqual([{ title: 'Too long', description: undefined, color: 'error' }])
  })

  it('keeps a write that met no signal for the next try', async () => {
    let send: (items: unknown[]) => Promise<void> = async () => {}
    vi.stubGlobal('useLiveQueue', (_key: string, sender: typeof send) => {
      send = sender
      return { pending: ref([]), add: () => {} }
    })
    stubApp({} as ShowReportView, { fail: () => ({ reason: 'Offline' }) })
    await useLiveShowReport('prf_1')
    await expect(send([{ id: 'x', type: 'timing', kind: 'half', at: 1 }])).rejects.toMatchObject({ reason: 'Offline' })
  })
})

describe('task rules and the licence form', () => {
  const positions = [{ id: 'ppos_1', name: 'Stage manager' }]

  it('names every kind of reference', () => {
    expect(ruleLabel('team:ppos_1', positions, t)).toBe('productions.rules.team {"position":"Stage manager"}')
    expect(ruleLabel('call:dress', positions, t)).toBe('productions.rules.call {"kind":"dress"}')
    expect(ruleLabel('document:productions.risk-assessment', positions, t)).toBe('productions.rules.document')
    expect(ruleLabel('core:published', positions, t)).toBe('productions.rules.core.published')
    expect(ruleChoices(positions, t).at(-1)).toEqual({ value: 'team:ppos_1', label: 'productions.rules.team {"position":"Stage manager"}' })
  })

  it('fills the form from a licence and sends only the fee columns its basis uses', () => {
    expect(licenceForm(null).workTitle).toBe('')
    const form = licenceForm({ workTitle: 'Hamlet', authors: null, kind: 'performance', rightsHolderId: null, reference: null, performancesLicensed: 4, licensedFrom: null, licensedTo: null, capacityLimit: null, restrictions: null, billingWording: null, billingNote: null, recording: 'no', feeBasis: 'royalty', flatMinor: 5000, royaltyBp: 1250, minimumMinor: null, royaltyMeasure: null, returnDueOn: null } as unknown as LicenceRow)
    expect(form).toMatchObject({ workTitle: 'Hamlet', authors: '', royaltyPercent: 12.5, royaltyMeasure: 'box-office.net-of-vat' })
    const body = licenceBody(form)
    expect(body).toMatchObject({ workTitle: 'Hamlet', feeBasis: 'royalty' })
    expect(licenceBody({ ...form, feeBasis: 'flat' })).not.toMatchObject({ royaltyBp: 1250 })
  })
})
