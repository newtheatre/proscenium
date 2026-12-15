// Rehearsals this week: the week and filter from the address, and each call as a calendar item.
import { computed, reactive, ref } from 'vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { WeekCall } from '../../shared/week'
import { useRehearsalsWeek } from '../../app/composables/useRehearsalsWeek'
import { callHeading } from '../../app/utils/callHeading'

afterEach(() => vi.unstubAllGlobals())

const call = (id: string, over: Partial<WeekCall> = {}): WeekCall => ({ id, productionId: 'p', production: 'Hamlet', slug: 'ham let', kind: 'rehearsal', title: null, startsAt: 1000, endsAt: 2000, place: 'Studio', roomState: 'none', state: 'published', ...over }) as WeekCall

async function setup(query: Record<string, string | string[]> = {}, calls: WeekCall[] = []) {
  const route = reactive({ query: { ...query } as Record<string, unknown> })
  const replaced: Record<string, unknown>[] = []
  vi.stubGlobal('computed', computed)
  vi.stubGlobal('callHeading', callHeading)
  vi.stubGlobal('useT', () => ({ t: (key: string) => key }))
  vi.stubGlobal('useDates', () => ({ zone: ref('Europe/London'), range: (a: string, b: string) => `${a}..${b}`, toLocal: (ms: number) => `2026-03-0${ms / 1000}T10:00` }))
  vi.stubGlobal('useRoute', () => route)
  vi.stubGlobal('useRouter', () => ({ replace: async (to: { query: Record<string, unknown> }) => { replaced.push(to.query) } }))
  vi.stubGlobal('useAPI', async () => ({ data: ref({ calls }), status: ref('success') }))
  return { week: await useRehearsalsWeek(), replaced }
}

describe('the week and filter', () => {
  it('runs from the Monday of the week asked for', async () => {
    const { week } = await setup({ week: '2026-03-04' })
    expect(week.days.value).toEqual(['2026-03-02', '2026-03-03', '2026-03-04', '2026-03-05', '2026-03-06', '2026-03-07', '2026-03-08'])
    expect(week.heading.value).toBe('2026-03-02..2026-03-08')
  })

  it('takes the first of a repeated parameter, and today when it is not a date', async () => {
    expect((await setup({ week: ['2026-03-04', '2026-05-01'] })).week.days.value[0]).toBe('2026-03-02')
    const odd = (await setup({ week: 'soon' })).week.days.value
    expect(odd).toHaveLength(7)
    expect(odd[0]).not.toBe('soon')
  })

  it('reads the filter, defaulting to all on a day other than Monday', async () => {
    vi.useFakeTimers({ now: Date.parse('2026-03-03T10:00:00Z'), toFake: ['Date'] })
    expect((await setup({ show: 'lost' })).week.show.value).toBe('lost')
    expect((await setup({ show: 'rubbish' })).week.show.value).toBe('all')
    expect((await setup()).week.show.value).toBe('all')
    vi.useRealTimers()
  })

  it('defaults to rooms not yet confirmed on a Monday, the job people come for, unless the address says otherwise', async () => {
    vi.useFakeTimers({ now: Date.parse('2026-03-02T10:00:00Z'), toFake: ['Date'] })
    expect((await setup()).week.show.value).toBe('unconfirmed')
    expect((await setup({ show: 'all' })).week.show.value).toBe('all')
    expect((await setup({ week: '2026-03-16' })).week.show.value).toBe('unconfirmed')
    vi.useRealTimers()
  })

  it('steps by weeks and keeps the rest of the address', async () => {
    const { week, replaced } = await setup({ week: '2026-03-04', show: 'lost' })
    await week.step(1)
    expect(replaced.at(-1)).toEqual({ week: '2026-03-09', show: 'lost' })
    await week.step(-1)
    expect(replaced.at(-1)).toMatchObject({ week: '2026-02-23' })
    await week.go({ show: undefined })
    expect(replaced.at(-1)).toMatchObject({ show: undefined })
  })
})

describe('items', () => {
  // A Tuesday: on a Monday the usual filter is "unconfirmed", so the unfiltered count would change.
  beforeEach(() => vi.useFakeTimers({ now: Date.parse('2026-03-03T10:00:00Z'), toFake: ['Date'] }))
  afterEach(() => vi.useRealTimers())
  const calls = [
    call('c1', { title: 'Act one', roomState: 'requested' }),
    call('c2', { roomState: 'lost', state: 'draft', startsAt: 2000 }),
    call('c3', { state: 'cancelled', startsAt: 3000, place: '' }),
    call('c4'),
  ]

  it('says each call with its place, room and state', async () => {
    const { week } = await setup({ week: '2026-03-02' }, calls)
    const [c1, c2, c3, c4] = week.items.value
    expect(c1).toMatchObject({ id: 'c1', title: 'Hamlet: rehearsal, Act one', detail: 'Studio · rehearsals.planner.room.requested', colour: 5, day: '2026-03-01', to: '/members/productions/ham%20let?tab=rehearsals.rehearsals&week=2026-03-02&call=c1' })
    expect(c1!.state).toEqual({ label: 'rehearsals.planner.state.published', edge: 'solid', usual: true })
    expect(c2).toMatchObject({ colour: 5, state: { edge: 'dashed', usual: false } })
    expect(c3).toMatchObject({ title: 'Hamlet: rehearsal', colour: 8, state: { edge: 'dotted' } })
    expect(c4).toMatchObject({ colour: 1, detail: 'Studio' })
  })

  it('filters to rooms not yet confirmed or rooms lost', async () => {
    expect((await setup({ show: 'unconfirmed' }, calls)).week.items.value.map(i => i.id)).toEqual(['c1'])
    expect((await setup({ show: 'lost' }, calls)).week.items.value.map(i => i.id)).toEqual(['c2'])
    expect((await setup({}, calls)).week.items.value).toHaveLength(4)
  })
})
