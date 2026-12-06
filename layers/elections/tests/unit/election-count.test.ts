// The count tab: which contests need a count, when Declare is offered, and what running, resolving and declaring do.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ref } from 'vue'
import { stubApp } from '../../../../tests/unit/app-stubs'
import { useElectionCount } from '../../app/composables/useElectionCount'
import type { ContestView, ElectionConsole, NominationView } from '../../shared/views'

afterEach(() => vi.unstubAllGlobals())
vi.stubGlobal('ref', ref)

const contest = (id: string, over: Partial<ContestView> = {}): ContestView => ({ id, kind: 'seats', title: `Contest ${id}`, motionText: null, seats: 1, method: 'stv', threshold: null, voting: 'ballot', includeRon: false, withdrawnAt: null, subjectRef: null, subject: null, ...over })
const nomination = (id: string, contestId: string, state = 'valid') => ({ id, contestId, ballotName: `Name ${id}`, state }) as NominationView
const detail = (contests: ContestView[]) => ({ election: { id: 'e/1', title: 'AGM 2026' }, contests }) as unknown as ElectionConsole

async function setup(contests: ContestView[], nominations: NominationView[], counts: Record<string, unknown> = {}, answers: unknown[] = [], confirmed = true) {
  const app = stubApp(null, {
    reply: (path) => {
      if (path.endsWith('/nominations')) return { nominations }
      const m = /contests\/([^/]+)\/count$/.exec(path)
      return { count: counts[decodeURIComponent(m![1]!)] ?? null }
    },
  })
  const sent: { path: string, body?: object }[] = []
  vi.stubGlobal('useConfirm', () => ({ confirm: async () => confirmed }))
  vi.stubGlobal('useElectionsAct', () => ({ refusal: { value: null }, send: async (path: string, body?: object) => {
    sent.push({ path, body })
    return answers.length ? answers.shift() : { ok: true }
  },
  }))
  const pending: Promise<void>[] = []
  vi.stubGlobal('useAsyncData', (_key: string, fetcher: () => Promise<unknown>) => {
    const data = ref<unknown>(null)
    const load = async () => { data.value = await fetcher() }
    pending.push(load())
    return { data, status: ref('success'), error: ref(null), refresh: load }
  })
  const done = vi.fn()
  const count = useElectionCount(() => detail(contests), done)
  await Promise.all(pending)
  return { count, sent, done, app }
}

describe('what needs a count', () => {
  it('leaves out a withdrawn contest and an unopposed seat, and reads names from valid nominations only', async () => {
    const a = contest('a', { seats: 1 })
    const b = contest('b', { seats: 1 })
    const c = contest('c', { voting: 'show-of-hands' })
    const d = contest('d', { withdrawnAt: 5 })
    const { count, app } = await setup([a, b, c, d], [nomination('n1', 'a'), nomination('n2', 'b'), nomination('n3', 'b'), nomination('n4', 'b', 'rejected')])
    expect(count.contests.value.map(x => x.id)).toEqual(['a', 'b', 'c'])
    expect(count.unopposed(a)).toBe(true)
    expect(count.unopposed(b)).toBe(false)
    expect(count.unopposed(contest('m', { kind: 'motion' }))).toBe(false)
    expect(count.unopposed(contest('r', { includeRon: true }))).toBe(false)
    expect(count.needsCount(a)).toBe(false)
    expect(count.needsCount(b)).toBe(true)
    expect(count.needsCount(c)).toBe(false)
    expect(count.namesOf(b)).toEqual({ n2: 'Name n2', n3: 'Name n3' })
    expect(app.calls.map(x => x.path)).toContain('/api/elections/e%2F1/nominations')
    expect(app.calls.map(x => x.path)).not.toContain('/api/elections/contests/c/count')
  })

  it('is ready once every contest that needs a count has one', async () => {
    const b = contest('b')
    const none = await setup([b], [nomination('n2', 'b'), nomination('n3', 'b')])
    expect(none.count.ready.value).toBe(false)
    expect(none.count.countOf(b)).toBeNull()
    const some = await setup([b], [nomination('n2', 'b'), nomination('n3', 'b')], { b: { id: 'count1' } })
    expect(some.count.countOf(b)).toEqual({ id: 'count1' })
    expect(some.count.ready.value).toBe(true)
  })
})

describe('run, resolve and declare', () => {
  const b = contest('b')
  const noms = [nomination('n2', 'b'), nomination('n3', 'b')]

  it('runs a count, toasts it and refreshes', async () => {
    const { count, sent, app } = await setup([b], noms, {}, [{ countId: 'c1' }])
    await count.run(b)
    expect(sent[0]!.path).toBe('/api/elections/contests/b/count')
    expect(count.ties.value).toEqual({ b: null })
    expect(app.toasts[0]).toMatchObject({ color: 'success', title: expect.stringContaining('elections.count.counted') })
    expect(app.calls.filter(x => x.path.endsWith('/nominations'))).toHaveLength(2)
  })

  it('keeps a tie it stopped at, with no toast', async () => {
    const tie = { stage: 2, among: ['n2', 'n3'], purpose: 'elect' }
    const { count, app } = await setup([b], noms, {}, [{ tieNeeded: tie }])
    await count.run(b)
    expect(count.ties.value).toEqual({ b: tie })
    expect(app.toasts).toEqual([])
  })

  it('does nothing more when the count is refused', async () => {
    const { count, app } = await setup([b], noms, {}, [null])
    await count.run(b)
    expect(count.ties.value).toEqual({})
    expect(app.calls.filter(x => x.path.endsWith('/nominations'))).toHaveLength(1)
  })

  it('settles a tie, then counts again', async () => {
    const { count, sent } = await setup([b], noms, {}, [{ ok: true }, { countId: 'c2' }])
    await count.resolve(b, 'room', 'n2')
    expect(sent.map(s => s.path)).toEqual(['/api/elections/contests/b/tie', '/api/elections/contests/b/count'])
    expect(sent[0]!.body).toEqual({ how: 'room', chosen: 'n2' })
    const refused = await setup([b], noms, {}, [null])
    await refused.count.resolve(b, 'app')
    expect(refused.sent).toHaveLength(1)
    expect(refused.sent[0]!.body).toEqual({ how: 'app', chosen: null })
  })

  it('declares only when confirmed and accepted', async () => {
    const yes = await setup([b], noms)
    await yes.count.declare()
    expect(yes.sent[0]!.path).toBe('/api/elections/e%2F1/declare')
    expect(yes.app.toasts[0]).toMatchObject({ title: 'elections.count.declared' })
    expect(yes.done).toHaveBeenCalledOnce()
    const no = await setup([b], noms, {}, [], false)
    await no.count.declare()
    expect(no.sent).toEqual([])
    const refused = await setup([b], noms, {}, [null])
    await refused.count.declare()
    expect(refused.done).not.toHaveBeenCalled()
  })
})
