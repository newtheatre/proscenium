// BC-18: a licence fee falling due becomes one approved request on the production's Rights line, keyed
// on the fee; announced again it is replaced, withdrawn it is withdrawn, and it waits for an approved budget.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock, type EventRow } from '#kit'
import { call, env, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import { ensureSystemAccounts } from '../../../finance/server/services'
import seed from '../../server/listeners/categories'
import listener from '../../server/listeners/licence-fee'
import waiting from '../../server/jobs/licence-fee'
import budgetsPost from '../../server/api/budgets/budgets/index.post'
import proposePost from '../../server/api/budgets/budgets/[id]/propose.post'
import approvePost from '../../server/api/budgets/budgets/[id]/approve.post'
import linesPost from '../../server/api/budgets/budgets/[id]/lines.post'

const handle = server({
  'POST /api/budgets/budgets': budgetsPost,
  'POST /api/budgets/budgets/:id/propose': proposePost,
  'POST /api/budgets/budgets/:id/approve': approvePost,
  'POST /api/budgets/budgets/:id/lines': linesPost,
})
const NOV_30 = Date.UTC(2026, 10, 30, 12) // not-policy: a test's moment
const MANAGE = ['budgets.budget.view', 'budgets.budget.manage', 'budgets.budget.approve']
const manager = person(MANAGE, { reassertedAt: NOV_30 })
const treasurer = person([...MANAGE, 'budgets.claim.approve-any'], { reassertedAt: NOV_30 })

async function ok<T = any>(path: string, body: unknown, actor = manager): Promise<T> {
  const response = await call(handle, 'POST', path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  const json = await response.json() as T
  expect(response.status, JSON.stringify(json)).toBe(200)
  return json
}

/** A production with an approved budget holding a Rights line, or only a draft one. */
async function production(approved = true): Promise<{ productionId: string, budgetId: string, lineId: string }> {
  const productionId = newId('prd')
  await env.DB.prepare("INSERT INTO core_productions (id, slug, title, kind, state, listed, credits_public, interval_count, advisories_confirmed_none, first_starts_at, created_at) VALUES (?, ?, 'Medea', 'own', 'draft', 1, 1, 0, 0, ?, ?)").bind(productionId, productionId, NOV_30, NOV_30).run()
  const { budgetId } = await ok('/api/budgets/budgets', { scope: 'production', productionId, name: `Medea ${productionId}` })
  const categoryId = (await rows<{ id: string }>("SELECT id FROM budgets_categories WHERE slug = 'rights'"))[0]!.id
  const { lineId } = await ok(`/api/budgets/budgets/${budgetId}/lines`, { name: 'Rights', kind: 'expense', categoryId, amountMinor: 50_000 })
  if (approved) await approve(budgetId)
  return { productionId, budgetId, lineId }
}
async function approve(budgetId: string) {
  await ok(`/api/budgets/budgets/${budgetId}/propose`, {})
  await ok(`/api/budgets/budgets/${budgetId}/approve`, {}, treasurer)
}

let at = NOV_30
/** Announces as Productions does: the event row, then the listener in a unit of its own. */
async function announce(name: 'fee-due' | 'fee-withdrawn', payload: Record<string, unknown>): Promise<EventRow> {
  const event: EventRow = { id: newId('evt'), name: `productions.licence.${name}`, recordType: null, recordId: null, payload, announcedAt: ++at }
  await env.DB.prepare('INSERT INTO core_events (id, name, payload, announced_at, unit_id) VALUES (?, ?, ?, ?, ?)').bind(event.id, event.name, JSON.stringify(payload), event.announcedAt, newId('unt')).run()
  await inContext(async () => {
    const unit = createUnit()
    await listener(event, unit.view())
    await unit.commit()
  })
  return event
}
const due = (productionId: string, feeId: string, over: Record<string, unknown> = {}) =>
  announce('fee-due', { feeId, licenceId: 'pli_1', productionId, kind: 'flat', amountMinor: 30_000, currency: 'GBP', dueOn: '2027-01-15', estimated: false, ...over })
const requests = (feeId: string) => rows<{ state: string, amount_minor: number, needed_by: string, description: string, requested_by: string | null }>(
  "SELECT state, amount_minor, needed_by, description, requested_by FROM budgets_spending_requests WHERE source_module = 'productions' AND source_type = 'licence-fee' AND source_id = ?", feeId)

beforeAll(async () => {
  setClock(NOV_30)
  for (const id of ['finance', 'budgets', 'productions']) await setModule(id, true)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true })
    await ensureSystemAccounts(unit.view(), 'budgets')
    await seed({ payload: { moduleId: 'budgets' } } as never, unit.view())
    await unit.commit()
  })
})

describe('a licence fee as a commitment (BC-18)', () => {
  it('makes one approved request on the Rights line, and the same event twice leaves one', async () => {
    const { productionId, lineId } = await production()
    const feeId = newId('plfe')
    const event = await due(productionId, feeId)
    await inContext(async () => {
      const unit = createUnit()
      await listener(event, unit.view())
      await unit.commit()
    })
    expect(await requests(feeId)).toEqual([{ state: 'approved', amount_minor: 30_000, needed_by: '2027-01-15', description: 'Licence fee: flat fee', requested_by: null }])
    expect((await rows('SELECT 1 FROM budgets_spending_requests WHERE line_id = ?', lineId)).length).toBe(1)
  })

  it('replaces it when the fee is announced again, keeps a deposit and a balance apart, and withdraws it', async () => {
    const { productionId } = await production()
    const [deposit, balance] = [newId('plfe'), newId('plfe')]
    await due(productionId, deposit, { kind: 'deposit', amountMinor: 10_000 })
    await due(productionId, balance, { kind: 'royalty', amountMinor: 20_000, estimated: true })
    await due(productionId, deposit, { kind: 'deposit', amountMinor: 12_000, dueOn: '2027-02-01' })
    expect(await requests(deposit)).toMatchObject([{ state: 'approved', amount_minor: 12_000, needed_by: '2027-02-01' }])
    expect(await requests(balance)).toMatchObject([{ state: 'approved', amount_minor: 20_000, description: 'Licence fee: royalty, estimated' }])
    await announce('fee-withdrawn', { feeId: deposit, licenceId: 'pli_1', productionId })
    expect(await requests(deposit)).toMatchObject([{ state: 'withdrawn' }])
    expect(await requests(balance)).toMatchObject([{ state: 'approved' }])
  })

  it('waits as a job until the production has an approved budget, and a later withdrawal wins', async () => {
    const { productionId, budgetId } = await production(false)
    const [kept, dropped] = [newId('plfe'), newId('plfe')]
    const first = await due(productionId, kept)
    const second = await due(productionId, dropped)
    await announce('fee-withdrawn', { feeId: dropped, licenceId: 'pli_1', productionId })
    expect(await requests(kept)).toEqual([])
    const jobs = await rows<{ id: string, payload: string }>("SELECT id, payload FROM core_jobs WHERE name = 'budgets.licence-fee'")
    expect(jobs.map(j => JSON.parse(j.payload).eventId)).toEqual(expect.arrayContaining([first.id, second.id]))
    const run = async (eventId: string) => {
      const deferred: string[] = []
      await inContext(async () => {
        const unit = createUnit()
        await waiting({ eventId }, unit.view(), { id: 'job', name: 'budgets.licence-fee', attempts: 1, deferrals: 0, defer: r => deferred.push(r) } satisfies Parameters<typeof waiting>[2])
        await unit.commit()
      })
      return deferred
    }
    expect(await run(first.id)).toEqual(['budgets.licence-fee.no-budget'])
    await approve(budgetId)
    expect(await run(first.id)).toEqual([])
    expect(await run(second.id)).toEqual([])
    expect(await requests(kept)).toMatchObject([{ state: 'approved', amount_minor: 30_000 }])
    expect(await requests(dropped)).toEqual([])
  })
})
