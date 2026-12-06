// Governance's screen composables: what each sends, says and offers, with Nuxt's auto-imports stood in for.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import type { Refusal } from '../../../../tests/unit/app-stubs'
import type { ActionRow, MeetingItem } from '../../shared/governance'
import type { FeedbackRow } from '../../server/feedback'
import type { DocumentRow } from '../../server/register/documents'
import { useArchiving } from '../../app/composables/useArchiving'
import { useDocumentLabels } from '../../app/composables/useDocumentLabels'
import { useFeedbackTriage } from '../../app/composables/useFeedbackTriage'
import { useGovernanceAct } from '../../app/composables/useGovernanceAct'
import { useMeeting } from '../../app/composables/useMeeting'
import { useMeetingActions } from '../../app/composables/useMeetingActions'

let confirmed = true
const fail = (match: string) => (path: string): Refusal | undefined => path.includes(match) ? { reason: 'Refused' } : undefined
function app(answer: Parameters<typeof stubApp>[1] = {}) {
  const stubbed = stubApp(null, answer)
  vi.stubGlobal('useRefusal', () => ({ toRefusal: (e: unknown) => e as Refusal, fieldErrors: () => [{ name: 'title', message: 'Needed' }] }))
  vi.stubGlobal('useConfirm', () => ({ confirm: async () => confirmed }))
  vi.stubGlobal('useDates', () => ({ day: (d: string) => `day ${d}` }))
  vi.stubGlobal('useGovernanceAct', useGovernanceAct)
  return stubbed
}
beforeEach(() => {
  confirmed = true
})
afterEach(() => vi.unstubAllGlobals())

describe('useGovernanceAct', () => {
  it('sends with an idempotency key and answers what the route said', async () => {
    const { calls } = app({ reply: () => ({ id: 'x' }) })
    const { act, refusal, busy } = useGovernanceAct()
    expect(await act('/api/governance/things', { method: 'POST', body: {} })).toEqual({ id: 'x' })
    expect(calls[0]!.options?.headers?.['idempotency-key']).toBeTruthy()
    expect(refusal.value).toBeNull()
    expect(busy.value).toBe(false)
  })

  it('keeps a refusal and hands its field errors to the form', async () => {
    app({ fail: fail('things') })
    const { act, refusal } = useGovernanceAct()
    const setErrors = vi.fn()
    expect(await act('/api/governance/things', { method: 'POST' }, { setErrors })).toBe(false)
    expect(refusal.value).toEqual({ reason: 'Refused' })
    expect(setErrors).toHaveBeenCalledWith([{ name: 'title', message: 'Needed' }])
  })
})

describe('useMeetingActions', () => {
  const action = { id: 'a1', words: 'Book the room' } as ActionRow

  it('marks an action done at once and drops one only once confirmed', async () => {
    const { calls, toasts } = app()
    const done = vi.fn()
    const { close } = useMeetingActions(done)
    expect(await close(action, 'done')).toBe(true)
    confirmed = false
    expect(await close(action, 'dropped')).toBe(false)
    confirmed = true
    expect(await close(action, 'dropped')).toBe(true)
    expect(calls.map(c => c.options?.body)).toEqual([{ state: 'done', note: null }, { state: 'dropped', note: null }])
    expect(toasts.map(t => t.title)).toEqual(['governance.actions-list.closed.done', 'governance.actions-list.closed.dropped'])
    expect(done).toHaveBeenCalledTimes(2)
  })

  it('says nothing and reads nothing again when refused', async () => {
    const { toasts } = app({ fail: fail('close') })
    const done = vi.fn()
    expect(await useMeetingActions(done).close(action, 'done')).toBe(false)
    expect(toasts).toEqual([])
    expect(done).not.toHaveBeenCalled()
  })
})

describe('useFeedbackTriage', () => {
  const report = (state: FeedbackRow['state']) => ({ id: 'r1', state }) as FeedbackRow

  it('offers only the moves a state may make, forwarding through the window', async () => {
    const { calls, toasts } = app()
    const forward = vi.fn()
    const close = vi.fn()
    const done = vi.fn()
    const { items } = useFeedbackTriage(done, forward, close)
    const fresh = items(report('new'))
    expect(fresh.map(i => i.label)).toEqual(['acknowledged', 'forwarded', 'done', 'dismissed'].map(m => `governance.feedback-queue.move.${m}`))
    expect(items(report('acknowledged')).map(i => i.label)).toEqual(['governance.feedback-queue.move.done', 'governance.feedback-queue.move.dismissed'])
    expect(items(report('done'))).toEqual([])
    for (const item of fresh) await (item.onSelect as () => unknown)()
    expect(forward).toHaveBeenCalledTimes(1)
    expect(close.mock.calls.map(c => c[1])).toEqual(['done', 'dismissed'])
    expect(calls.map(c => (c.options?.body as { to: string }).to)).toEqual(['acknowledged'])
    expect(toasts).toHaveLength(1)
    expect(done).toHaveBeenCalledTimes(1)
  })

  it('sends the link with a forward and a note when closing, and answers false when refused', async () => {
    const { calls } = app({ fail: (path, method) => method === 'POST' && path.includes('r2') ? { reason: 'Moved already' } : undefined })
    const { move, refusal } = useFeedbackTriage(vi.fn(), vi.fn(), vi.fn())
    expect(await move(report('new'), 'forwarded', { forwardedRef: 'https://example.org/1' })).toBe(true)
    expect(calls[0]!.options?.body).toEqual({ to: 'forwarded', forwardedRef: 'https://example.org/1' })
    expect(await move(report('new'), 'done', { note: 'Fixed in the next release' })).toBe(true)
    expect(calls[1]!.options?.body).toEqual({ to: 'done', note: 'Fixed in the next release' })
    expect(await move(report('new'), 'dismissed', { note: '' })).toBe(true)
    expect(calls[2]!.options?.body).toEqual({ to: 'dismissed' })
    expect(await move({ id: 'r2', state: 'new' } as FeedbackRow, 'done')).toBe(false)
    expect(refusal.value).toEqual({ reason: 'Moved already' })
  })
})

describe('useDocumentLabels', () => {
  const doc = (over: Partial<DocumentRow>) => ({ kind: 'policy', state: 'current', latest: 1, current: 1, nextReviewOn: null, ...over }) as DocumentRow

  it('names the kind, the state as a badge, and a line with the review and a waiting version', () => {
    app()
    const labels = useDocumentLabels(() => [{ id: 'policy', label: 'governance.kinds.policy' }])
    expect(labels.kindName('policy')).toBe('governance.kinds.policy')
    expect(labels.kindName('unknown')).toBe('unknown')
    expect(labels.state(doc({ state: 'lapsed' }))).toEqual({ tone: 'danger', label: 'governance.document-states.lapsed' })
    expect(labels.line(doc({}))).toBe('governance.kinds.policy')
    expect(labels.line(doc({ nextReviewOn: '2027-01-01', latest: 2 }))).toBe('governance.kinds.policy · governance.documents.review-by {"date":"day 2027-01-01"} · governance.documents.waiting {"number":2}')
    expect(labels.line(doc({ state: 'retired', nextReviewOn: '2027-01-01' }))).toBe('governance.kinds.policy')
  })
})

describe('useArchiving', () => {
  it('archives with Undo, restores with a toast, and offers the item that fits', async () => {
    const { calls, toasts, offers } = app()
    const refresh = vi.fn(async () => {})
    const { item } = useArchiving(() => '/api/governance/posts/p1', () => 'Treasurer', refresh)
    expect(item(false).label).toBe('governance.archive.archive')
    expect(item(true).label).toBe('governance.archive.restore')
    item(false).onSelect()
    await vi.waitFor(() => expect(offers).toHaveLength(1))
    await offers[0]!.undo()
    item(true).onSelect()
    await vi.waitFor(() => expect(toasts).toHaveLength(1))
    expect(calls.map(c => c.options?.body)).toEqual([{ archived: true }, { archived: false }, { archived: false }])
    await vi.waitFor(() => expect(refresh).toHaveBeenCalledTimes(3))
  })

  it('leaves the page as it was when refused', async () => {
    const { offers, toasts } = app({ fail: fail('p1') })
    const refresh = vi.fn(async () => {})
    const { item, refusal } = useArchiving(() => '/api/governance/posts/p1', () => 'Treasurer', refresh)
    item(false).onSelect()
    item(true).onSelect()
    await vi.waitFor(() => expect(refusal.value).toEqual({ reason: 'Refused' }))
    expect(offers).toEqual([])
    expect(toasts).toEqual([])
    expect(refresh).not.toHaveBeenCalled()
  })
})

describe('useMeeting', () => {
  const item = (id: string) => ({ id, title: id }) as MeetingItem

  it('sends each change to the meeting and reads it again', async () => {
    const { calls, toasts } = app({ reply: path => path.endsWith('/held') ? { minutesDocumentId: 'doc1' } : undefined })
    const done = vi.fn()
    const m = useMeeting(() => 'm 1', done)
    await m.sendAgenda('AGM')
    await m.sendAgenda('AGM', 'Room changed')
    expect(await m.markHeld('AGM')).toEqual({ minutesDocumentId: 'doc1' })
    await m.cancel('Snow')
    await m.apologies(true)
    await m.apologies(false)
    await m.mark('acc1', 'present')
    await m.addAttendee('acc2')
    await m.move([item('a'), item('b'), item('c')], item('c'), 0)
    await m.removeItem(item('b'))
    expect(calls.map(c => `${c.options?.method} ${c.path}`)).toEqual([
      'POST /api/governance/meetings/m%201/agenda',
      'POST /api/governance/meetings/m%201/agenda',
      'POST /api/governance/meetings/m%201/held',
      'POST /api/governance/meetings/m%201/cancel',
      'POST /api/governance/meetings/m%201/apologies',
      'POST /api/governance/meetings/m%201/apologies',
      'PUT /api/governance/meetings/m%201/attendance',
      'POST /api/governance/meetings/m%201/attendees',
      'PUT /api/governance/meetings/m%201/items/order',
      'DELETE /api/governance/meetings/m%201/items/b',
    ])
    expect(calls[1]!.options?.body).toEqual({ lateReason: 'Room changed' })
    expect(calls[8]!.options?.body).toEqual({ ids: ['c', 'a', 'b'] })
    expect(toasts).toHaveLength(8)
    expect(done).toHaveBeenCalledTimes(10)
  })

  it('sends nothing unconfirmed, and nothing is read again after a refusal', async () => {
    const { calls } = app({ fail: fail('cancel') })
    const done = vi.fn()
    const m = useMeeting(() => 'm1', done)
    confirmed = false
    expect(await m.sendAgenda('AGM')).toBe(false)
    expect(await m.markHeld('AGM')).toBe(false)
    expect(await m.removeItem(item('a'))).toBe(false)
    expect(calls).toEqual([])
    expect(await m.cancel('Snow')).toBe(false)
    expect(done).not.toHaveBeenCalled()
  })
})
