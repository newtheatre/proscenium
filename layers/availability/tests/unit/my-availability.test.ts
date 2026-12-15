// My availability: the days in view, and painting a stroke as a day's entry or into the pattern.
import { computed, reactive, ref } from 'vue'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { useMyAvailability, type Mine } from '../../app/composables/useMyAvailability'

afterEach(() => vi.unstubAllGlobals())

const mine = (over: Partial<Mine> = {}) => ({ today: '2026-03-04', horizon: '', grid: { step: 30, dayStarts: '08:00', dayEnds: '23:00' }, profile: {}, patterns: [], exceptions: [], days: [], commitments: {}, requests: [], ...over }) as unknown as Mine
const pattern = { id: 'p1', label: 'Term time', startsOn: '2026-01-01', endsOn: '2026-06-30', lines: [] }

async function setup(data: Mine, query: Record<string, unknown> = {}, opts: { phone?: boolean, fail?: boolean, home?: string | null } = {}) {
  const app = stubApp(null, { fail: () => opts.fail ? { reason: 'full', remedy: 'wait' } : undefined, reply: path => path.includes('/exceptions/') ? { restore: { id: 'x' } } : {} })
  const route = reactive({ query })
  const replaced: Record<string, unknown>[] = []
  vi.stubGlobal('useScreenQuery', () => ref(!!opts.phone))
  vi.stubGlobal('useRoute', () => route)
  vi.stubGlobal('useRouter', () => ({ replace: async (to: { query: Record<string, unknown> }) => { replaced.push(to.query) } }))
  vi.stubGlobal('useDates', () => ({ zone: ref('Europe/London'), range: (a: string, b: string) => `${a}..${b}` }))
  vi.stubGlobal('useRefusal', () => ({ toRefusal: (e: unknown) => e, phrase: (s?: string) => s ? `said ${s}` : undefined }))
  vi.stubGlobal('computed', computed)
  const refresh = vi.fn(async () => {})
  vi.stubGlobal('useAPI', async () => ({ data: ref(data), status: ref('success'), error: ref(null), refresh }))
  const view = await useMyAvailability(opts.home === undefined ? {} : { home: ref(opts.home) })
  return { view, app, replaced, refresh }
}

describe('the days in view', () => {
  it('shows a rolling week from the day asked on a wide screen, not the week from Monday', async () => {
    const { view } = await setup(mine(), { from: '2026-03-05' })
    expect(view.query.value).toEqual({ from: '2026-03-05', to: '2026-03-11' })
    expect(view.heading.value).toBe('2026-03-05..2026-03-11')
  })

  it('shows three days from the day asked on a phone', async () => {
    expect((await setup(mine(), { from: '2026-03-05' }, { phone: true })).view.query.value).toEqual({ from: '2026-03-05', to: '2026-03-07' })
  })

  it('starts at the page\'s home day, else today, when the address has no date', async () => {
    expect((await setup(mine(), { from: 'nonsense' }, { home: '2026-04-15', phone: true })).view.query.value.from).toBe('2026-04-15')
    const today = (await setup(mine(), {}, { phone: true })).view.query.value.from
    expect(today).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  it('moves by the days shown', async () => {
    const wide = await setup(mine(), { from: '2026-03-05' })
    await wide.view.move(1)
    expect(wide.replaced.at(-1)).toEqual({ from: '2026-03-12' })
    await wide.view.move(-1)
    expect(wide.replaced.at(-1)).toEqual({ from: '2026-02-26' })
    const narrow = await setup(mine(), { from: '2026-03-05' }, { phone: true })
    await narrow.view.move(1)
    expect(narrow.replaced.at(-1)).toEqual({ from: '2026-03-08' })
    await narrow.view.go(undefined)
    expect(narrow.replaced.at(-1)).toEqual({ from: undefined })
  })
})

describe('patterns', () => {
  it('finds the pattern a date falls in, and labels the days it covers', async () => {
    const { view } = await setup(mine({ patterns: [pattern, { ...pattern, id: 'p2', label: 'Open', startsOn: '2026-07-01', endsOn: null }], days: [{ date: '2026-03-02', pieces: [] }, { date: '2026-08-01', pieces: [] }, { date: '2025-01-01', pieces: [] }] }))
    expect(view.patternOn('2026-03-02')?.id).toBe('p1')
    expect(view.patternOn('2026-12-31')?.id).toBe('p2')
    expect(view.patternOn('2025-01-01')).toBeUndefined()
    expect(view.patternLabels.value).toEqual({ '2026-03-02': 'Term time', '2026-08-01': 'Open' })
  })
})

describe('painting', () => {
  const part = { date: '2026-03-02', start: 600, end: 660 }

  it('paints a day with no pattern straight away, as that day alone', async () => {
    const { view, app, refresh } = await setup(mine())
    await view.paint(part)
    expect(app.calls[0]).toEqual({ path: '/api/availability/paint', options: { method: 'POST', body: { date: '2026-03-02', from: '10:00', until: '11:00', level: 'busy', target: 'days' } } })
    expect(refresh).toHaveBeenCalledOnce()
    expect(view.saving.value).toBe(false)
  })

  it('sends a whole day without times', async () => {
    const { view, app } = await setup(mine())
    view.tool.value = 'clear'
    await view.paint({ date: '2026-03-02', start: 0, end: 1440 })
    expect(app.calls[0]!.options!.body).toMatchObject({ from: null, until: null, level: 'clear' })
  })

  it('asks what a stroke on a pattern day changes, then remembers the answer', async () => {
    const { view, app } = await setup(mine({ patterns: [pattern] }))
    view.paint(part)
    expect(view.pending.value).toEqual(part)
    expect(app.calls).toEqual([])
    view.choose('pattern')
    expect(view.pending.value).toBeNull()
    expect(view.target.value).toBe('pattern')
    await vi.waitFor(() => expect(app.calls).toHaveLength(1))
    expect(app.calls[0]!.options!.body).toMatchObject({ target: 'pattern' })
    await view.paint(part)
    expect(app.calls).toHaveLength(2)
    expect(view.pending.value).toBeNull()
  })

  it('records choosing before any stroke without sending', async () => {
    const { view, app } = await setup(mine({ patterns: [pattern] }))
    view.choose('days')
    expect(view.target.value).toBe('days')
    expect(app.calls).toEqual([])
  })

  it('marks an imported block free for its day, once', async () => {
    const { view, app } = await setup(mine())
    await view.markFree()
    expect(app.calls).toEqual([])
    view.imported.value = { date: '2026-03-02', start: 540, end: 600, label: 'Work' }
    await view.markFree()
    expect(view.imported.value).toBeNull()
    expect(app.calls[0]!.options!.body).toMatchObject({ from: '09:00', until: '10:00', level: 'free', target: 'days' })
  })

  it('says why when a paint is refused', async () => {
    const { view, app } = await setup(mine(), {}, { fail: true })
    await view.paint(part)
    expect(app.toasts[0]).toEqual({ title: 'said full', description: 'said wait', color: 'error' })
    expect(view.saving.value).toBe(false)
  })
})

describe('entries and requests', () => {
  it('removes an entry and offers to put it back', async () => {
    const { view, app, refresh } = await setup(mine())
    await view.removeEntry('e1')
    expect(app.calls[0]).toMatchObject({ path: '/api/availability/exceptions/e1', options: { method: 'DELETE' } })
    expect(app.offers[0]!.message).toBe('availability.mine.entry-removed')
    await app.offers[0]!.undo()
    expect(app.calls[1]).toEqual({ path: '/api/availability/exceptions/restore', options: { method: 'POST', body: { id: 'x' } } })
    expect(refresh).toHaveBeenCalledTimes(2)
  })

  it('answers a request and says so', async () => {
    const { view, app } = await setup(mine())
    await view.answer('r1')
    expect(app.calls[0]!.path).toBe('/api/availability/requests/r1/answer')
    expect(app.toasts[0]).toEqual({ title: 'availability.mine.answered', color: 'success' })
  })

  it('says why when either is refused', async () => {
    const { view, app } = await setup(mine(), {}, { fail: true })
    await view.removeEntry('e1')
    await view.answer('r1')
    expect(app.toasts.map(t => t.color)).toEqual(['error', 'error'])
    expect(app.offers).toEqual([])
  })
})
