// The responses screen (FB-401 to FB-403): its view in the address, the ticked rows, the columns kept
// on the device, one response beside the table and the move window, with Nuxt's auto-imports stood in for.
import { nextTick, reactive, ref, watch } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp, type Refusal } from '../../../../tests/unit/app-stubs'
import { useFormsMove } from '../../app/composables/useFormsMove'
import { useFormsResponse, type FormsMove, type FormsResponseReview } from '../../app/composables/useFormsResponse'
import { useFormsResponsesChoice } from '../../app/composables/useFormsResponsesChoice'
import { useFormsResponsesColumns } from '../../app/composables/useFormsResponsesColumns'
import { useFormsResponsesView } from '../../app/composables/useFormsResponsesView'

const settle = () => new Promise(resolve => setTimeout(resolve, 0))
const approve: FormsMove = { key: 'approve', label: 'Approve', to: 'Approved', toKind: 'approved', decision: true, needsReason: false }
const decline: FormsMove = { key: 'decline', label: 'Decline', to: 'Declined', toKind: 'declined', decision: true, needsReason: true }

function stubResponses(answer: Parameters<typeof stubApp>[1] = {}) {
  const app = stubApp(null, answer)
  vi.stubGlobal('watch', watch)
  const asked: unknown[] = []
  const confirm = async (what: unknown) => {
    asked.push(what)
    return true
  }
  vi.stubGlobal('useConfirm', () => ({ confirm }))
  return { ...app, asked }
}

afterEach(() => vi.unstubAllGlobals())

describe('useFormsResponsesView', () => {
  function stubRoute(query: Record<string, string> = {}) {
    const route = reactive({ query: { ...query } as Record<string, string | undefined> })
    const replaced: Record<string, unknown>[] = []
    stubApp(null)
    vi.stubGlobal('useRoute', () => route)
    vi.stubGlobal('useRouter', () => ({
      replace: ({ query: next }: { query: Record<string, string | undefined> }) => { replaced.push(next); route.query = next },
      resolve: ({ query: next }: { query: Record<string, string> }) => ({ fullPath: `?${new URLSearchParams(next)}` }),
    }))
    vi.stubGlobal('useDates', () => ({ zone: ref('Europe/London') }))
    return { route, replaced }
  }

  it('asks for whole days in the theatre\'s time zone and leaves the first page out', () => {
    stubRoute({ from: '2026-07-01', to: '2026-07-01', stage: 'new' })
    const { query, filtered, filterCount, page } = useFormsResponsesView()
    expect(query.value).toEqual({ from: Date.UTC(2026, 5, 30, 23), to: Date.UTC(2026, 6, 1, 23), stage: 'new' })
    expect(filtered.value).toBe(true)
    expect(filterCount.value).toBe(3)
    expect(page.value).toBe(1)
  })

  it('reads a day it cannot parse as no day at all', () => {
    stubRoute({ from: 'soon' })
    expect(useFormsResponsesView().query.value).toEqual({})
  })

  it('goes back to the first page and shuts the open response when the view changes', () => {
    const { replaced } = stubRoute({ page: '3', open: 'r1', stage: 'new' })
    const { stage, question, page } = useFormsResponsesView()
    stage.value = 'done'
    expect(replaced.at(-1)).toEqual({ stage: 'done' })
    question.value = 'q1'
    expect(replaced.at(-1)).toEqual({ stage: 'done', question: 'q1' })
    page.value = 2
    expect(replaced.at(-1)).toEqual({ stage: 'done', question: 'q1', page: '2' })
  })

  it('opens and closes a response without losing the view', () => {
    const { replaced } = stubRoute({ stage: 'new' })
    const { open, openTo, close, openId, clear, from, to } = useFormsResponsesView()
    open('r1')
    expect(openId.value).toBe('r1')
    expect(openTo('r2')).toBe('?stage=new&open=r2')
    close()
    expect(replaced.at(-1)).toEqual({ stage: 'new', open: undefined })
    from.value = '2026-01-01'
    to.value = null
    expect(replaced.at(-1)).toEqual({ stage: 'new', from: '2026-01-01' })
    clear()
    expect(replaced.at(-1)).toEqual({})
  })

  it('keeps the view to itself over another page, leaving that page\'s address alone', () => {
    const { route, replaced } = stubRoute({ tab: 'forms' })
    const { open, openTo, openId, close, stage, page, query, filterCount, clear } = useFormsResponsesView({ local: true })
    stage.value = 'new'
    page.value = 2
    expect(query.value).toEqual({ stage: 'new', page: 2 })
    expect(filterCount.value).toBe(1)
    open('r1')
    expect(openId.value).toBe('r1')
    // A row opens with a button there, never a link that would change the address.
    expect(openTo('r1')).toBeUndefined()
    close()
    expect(openId.value).toBeUndefined()
    expect(query.value).toEqual({ stage: 'new', page: 2 })
    clear()
    expect(query.value).toEqual({})
    expect(replaced).toEqual([])
    expect(route.query).toEqual({ tab: 'forms' })
  })
})

describe('useFormsResponsesChoice', () => {
  const stages = [{ key: 'new', name: 'New', kind: 'open', moves: [approve] }, { key: 'done', name: 'Done', kind: 'approved', moves: [] }]
  const rowsOf = (...ids: [string, string][]) => ids.map(([id, stage]) => ({ id, stage: { key: stage } }))

  it('offers the moves of the one stage every chosen row is in', async () => {
    stubResponses()
    const rows = ref(rowsOf(['a', 'new'], ['b', 'new'], ['c', 'done']))
    const choice = useFormsResponsesChoice(() => rows.value, () => stages)
    expect(choice.canMoveMany.value).toBe(true)
    expect(choice.allChosen.value).toBe(false)
    choice.choosing('a', true)
    choice.choosing('b', true)
    expect(choice.sharedMoves.value).toEqual([approve])
    expect(choice.allChosen.value).toBe('indeterminate')
    choice.choosing('c', true)
    expect(choice.sharedMoves.value).toBeNull()
    choice.choosing('a', false)
    choice.choosing('b', false)
    expect(choice.sharedMoves.value).toEqual([])
    choice.chooseAll(true)
    expect(choice.allChosen.value).toBe(true)
    rows.value = rowsOf(['a', 'new'])
    await nextTick()
    expect(choice.chosenRows.value.map(r => r.id)).toEqual(['a'])
    choice.chooseNone()
    expect(choice.chosenRows.value).toEqual([])
    choice.chooseAll(true)
    choice.chooseAll(false)
    expect(choice.chosen.value).toEqual({})
  })
})

describe('useFormsResponsesColumns', () => {
  it('keeps the hidden columns on the device for each form', () => {
    stubResponses()
    const stored = new Map<string, string>([['forms:columns:f1', '["q2"]']])
    vi.stubGlobal('localStorage', { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => void stored.set(k, v) })
    vi.stubGlobal('onMounted', (fn: () => void) => fn())
    const { hidden, columnItems } = useFormsResponsesColumns(() => 'f1', () => [{ questionId: 'q1', key: 'name', label: 'Name' }, { questionId: 'q2', key: 'age', label: '' }])
    expect(hidden.value).toEqual(['q2'])
    expect(columnItems.value.map(c => [c.label, c.checked])).toEqual([['Name', true], ['age', false]])
    columnItems.value[0]!.onUpdateChecked(false)
    columnItems.value[1]!.onUpdateChecked(true)
    expect(stored.get('forms:columns:f1')).toBe('["q1"]')
    const prevented = { done: false }
    columnItems.value[0]!.onSelect({ preventDefault: () => { prevented.done = true } } as Event)
    expect(prevented.done).toBe(true)
  })

  it('lasts for the visit when the device keeps nothing', () => {
    stubResponses()
    vi.stubGlobal('localStorage', { getItem: () => '{', setItem: () => { throw new Error('off') } })
    vi.stubGlobal('onMounted', (fn: () => void) => fn())
    const { hidden, columnItems } = useFormsResponsesColumns(() => 'f1', () => [{ questionId: 'q1', key: 'name', label: 'Name' }])
    expect(hidden.value).toEqual([])
    columnItems.value[0]!.onUpdateChecked(false)
    expect(hidden.value).toEqual(['q1'])
  })
})

const review = (more: Partial<FormsResponseReview> = {}): FormsResponseReview => ({ assigned: 3, submitted: 3, tally: null, summary: null, reviews: null, stage: 'Panel', mode: 'vote', open: true, released: false, conflicted: 0, quorum: null, quorate: true, canRelease: true, ...more })
const response = (more: Record<string, unknown> = {}) => ({ response: { id: 'r1', reference: 'F-1', version: 1, submittedAt: 0, respondentEmail: null }, revision: 2, revisions: 2, review: review({ submitted: 1 }), ...more })

describe('useFormsResponse', () => {
  it('loads the response the address names, and an earlier revision or the restricted answers on request', async () => {
    const { calls } = stubResponses({ reply: path => path.includes('/responses/r1') ? response() : undefined })
    const openId = ref<string | undefined>('r1')
    const { one, revision, revisionItems, load } = useFormsResponse(() => 'f1', () => openId.value, () => {})
    await settle()
    expect(one.value?.response.reference).toBe('F-1')
    expect(revisionItems.value.map(i => i.value)).toEqual([2, 1])
    revision.value = 1
    await settle()
    expect(calls.at(-1)?.path).toBe('/api/forms/forms/f1/responses/r1?revision=1')
    await load(true)
    expect(calls.at(-1)?.path).toBe('/api/forms/forms/f1/responses/r1?reveal=1')
    openId.value = undefined
    await nextTick()
    expect(one.value).toBeNull()
  })

  it('says why a response cannot be opened and shuts it', async () => {
    const { toasts } = stubResponses({ fail: () => ({ reason: 'Not found' }) })
    const closed = { count: 0 }
    useFormsResponse(() => 'f1', () => 'r9', () => { closed.count++ })
    await settle()
    expect(toasts[0]?.title).toBe('Not found')
    expect(closed.count).toBe(1)
  })

  it('runs an action again and releases the reviews, asking first when some are still out', async () => {
    const { calls, toasts, asked } = stubResponses({ reply: path => path.endsWith('/r1') ? response() : {}, fail: (path, method) => method === 'POST' && path.endsWith('/run') ? { reason: 'Too late' } : undefined })
    const { runAgain, release } = useFormsResponse(() => 'f1', () => 'r1', () => {})
    await settle()
    await runAgain('run1')
    expect(toasts.at(-1)?.title).toBe('Too late')
    await release()
    expect(asked).toHaveLength(1)
    expect(calls.some(c => c.path === '/api/forms/forms/f1/responses/r1/release')).toBe(true)
    expect(toasts.at(-1)?.title).toBe('forms.screens.review.released')
  })
})

describe('useFormsMove', () => {
  const one = (r: FormsResponseReview | null = null) => ({ one: { id: 'r1', reference: 'F-1', review: r } })

  it('previews what one response\'s move would do, and warns when the vote went the other way', async () => {
    stubResponses({ reply: path => path.endsWith('/preview') ? { previews: [{ action: 'award', label: 'Award' }] } : {} })
    const moving = ref<FormsMove | null>(null)
    const move = useFormsMove(() => 'f1', moving, () => one(review({ tally: { passed: true } as FormsResponseReview['tally'] })))
    moving.value = decline
    await settle()
    expect(move.previews.value).toEqual([{ action: 'award', label: 'Award' }])
    expect(move.warning.value).toBe('forms.screens.review.warn-passed')
  })

  it('warns of too few reviews before a decision', () => {
    stubResponses()
    const moving = ref<FormsMove | null>(approve)
    expect(useFormsMove(() => 'f1', moving, () => one(review({ quorum: 3, quorate: false }))).warning.value).toContain('forms.screens.review.warn-quorum')
    expect(useFormsMove(() => 'f1', moving, () => one(review({ submitted: 1 }))).warning.value).toContain('forms.screens.review.warn-waiting')
    expect(useFormsMove(() => 'f1', moving, () => one(review({ tally: { passed: false } as FormsResponseReview['tally'] }))).warning.value).toBe('forms.screens.review.warn-not-passed')
    expect(useFormsMove(() => 'f1', moving, () => one()).warning.value).toBeUndefined()
  })

  it('sends nothing without a reason a decision needs, then moves one response with its note', async () => {
    const { calls, toasts } = stubResponses()
    const moving = ref<FormsMove | null>(decline)
    const move = useFormsMove(() => 'f1', moving, () => one())
    expect(await move.submit()).toBeNull()
    expect(move.reasonError.value).toBe('forms.screens.responses.reason-needed')
    move.reason.value = ' Late '
    move.note.value = 'Sorry'
    expect(await move.submit()).toEqual({ cleared: false })
    expect(calls.at(-1)).toEqual({ path: '/api/forms/forms/f1/responses/r1/move', options: { method: 'POST', body: { move: 'decline', note: 'Sorry', reason: 'Late' } } })
    expect(toasts.at(-1)?.color).toBe('success')
    expect(moving.value).toBeNull()
  })

  it('moves several and says which were left and why', async () => {
    const { toasts } = stubResponses({ reply: path => path.endsWith('/move') ? { moved: 1, skipped: [{ reference: 'F-2', reason: 'Already there' }] } : {} })
    const moving = ref<FormsMove | null>(approve)
    const move = useFormsMove(() => 'f1', moving, () => ({ many: ['r1', 'r2'] }))
    expect(await move.submit()).toEqual({ cleared: false })
    expect(toasts.at(-1)).toMatchObject({ color: 'warning', description: expect.stringContaining('F-2: Already there') })
  })

  it('clears the choice when every response moved, and says why a move was refused', async () => {
    const refused: Refusal = { reason: 'Not now' }
    const app = stubResponses({ reply: () => ({ moved: 2, skipped: [] }) })
    const moving = ref<FormsMove | null>(approve)
    expect(await useFormsMove(() => 'f1', moving, () => ({ many: ['r1', 'r2'] })).submit()).toEqual({ cleared: true })
    expect(app.toasts.at(-1)?.color).toBe('success')
    const failing = stubResponses({ fail: () => refused })
    moving.value = approve
    expect(await useFormsMove(() => 'f1', moving, () => ({ many: ['r1'] })).submit()).toEqual({ cleared: false })
    moving.value = approve
    expect(await useFormsMove(() => 'f1', moving, () => one()).submit()).toEqual({ cleared: false })
    expect(failing.toasts.map(x => x.title)).toEqual(['Not now', 'Not now'])
  })
})
