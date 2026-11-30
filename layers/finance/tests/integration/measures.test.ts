// Finance's figures for Reports (REP-20): income and deferred income from sealed postings, keyed by
// the production and performance tags and the account, on the operating day each posting happened.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, setClock, usePoint } from '#kit'
import { ensureSystemAccounts, postEntries } from '../../server/services'
import income from '../../server/contributions/core.measure/income'
import deferredIncome from '../../server/contributions/core.measure/deferred-income'
import accountKind from '../../server/contributions/reports.key/account-kind'
import { inContext, rows, setModule } from '../../../../tests/integration/helpers'

const NOV_30 = Date.UTC(2026, 10, 30, 12)
const DAY = 86_400_000
const EARLY = Date.UTC(2026, 10, 30, 2) // not-policy: 02:00 London, still the night of 29 November
let incomeAccount = ''
let deferredAccount = ''

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
const source = (id: string) => ({ module: 'payments', type: 'payments.thing', id })
const tags = (production: string, performance: string | null) => ({ forModule: 'tickets', productionId: production, ...(performance ? { performanceId: performance } : {}) })
// A sale held as deferred income for a performance, and its recognition as income on the night.
const sold = (key: string, amount: number, at: number, production: string, performance: string) => ({
  key, source: source(key), kind: 'transfer' as const, occurredAt: at,
  entries: [
    { account: { key: 'tickets.cash' }, amountMinor: amount, forModule: 'tickets' },
    { account: { key: 'tickets.deferred' }, amountMinor: -amount, ...tags(production, performance) },
  ],
})
const recognised = (key: string, amount: number, at: number, production: string, performance: string) => ({
  key, source: source(key), kind: 'transfer' as const, occurredAt: at,
  entries: [
    { account: { key: 'tickets.deferred' }, amountMinor: amount, ...tags(production, performance) },
    { account: { key: 'tickets.income' }, amountMinor: -amount, ...tags(production, performance) },
  ],
})
const read = (figure: typeof income | typeof deferredIncome, query: Record<string, unknown>) =>
  inContext(() => figure.read!({ from: '2026-11-01', to: '2026-11-30', by: [], ...query } as never))

beforeAll(async () => {
  setClock(NOV_30)
  for (const id of ['finance', 'payments', 'tickets']) await setModule(id, true)
  await commit(unit => changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  await commit(async (unit) => {
    for (const id of ['finance', 'payments', 'tickets']) await ensureSystemAccounts(unit.view(), id)
  })
  incomeAccount = (await rows<{ id: string }>("SELECT id FROM finance_accounts WHERE system_key = 'tickets.income'"))[0]!.id
  deferredAccount = (await rows<{ id: string }>("SELECT id FROM finance_accounts WHERE system_key = 'tickets.deferred'"))[0]!.id
  await commit(unit => postEntries(unit.view(), sold('rep20:1', 3000, NOV_30 - 5 * DAY, 'pro_medea', 'prf_one')))
  await commit(unit => postEntries(unit.view(), sold('rep20:2', 2000, NOV_30 - 5 * DAY, 'pro_medea', 'prf_two')))
  await commit(unit => postEntries(unit.view(), sold('rep20:3', 500, NOV_30 - 5 * DAY, 'pro_panto', 'prf_three')))
  await commit(unit => postEntries(unit.view(), recognised('rep20:4', 3000, EARLY, 'pro_medea', 'prf_one')))
  await commit(unit => postEntries(unit.view(), recognised('rep20:5', 500, NOV_30, 'pro_panto', 'prf_three')))
  await commit(unit => postEntries(unit.view(), recognised('rep20:6', 900, Date.UTC(2026, 9, 10, 20), 'pro_panto', 'prf_three')))
})

describe('Finance\'s figures for Reports (REP-20)', () => {
  it('declares income and deferred income as money anyone who may see the ledger can read', () => {
    expect(income).toMatchObject({ label: 'finance.measures.income', unit: 'money', combine: 'sum', ability: 'finance.ledger.view' })
    expect(deferredIncome).toMatchObject({ label: 'finance.measures.deferred-income', unit: 'money', combine: 'level', ability: 'finance.ledger.view' })
  })

  it('counts income on the night it was recognised, by production, performance, account and day', async () => {
    expect(await read(income, {})).toEqual({ rows: [{ keys: {}, value: 3500, currency: 'GBP' }] })
    expect((await read(income, { by: ['production'] })).rows).toEqual(expect.arrayContaining([
      { keys: { production: 'pro_medea' }, value: 3000, currency: 'GBP' },
      { keys: { production: 'pro_panto' }, value: 500, currency: 'GBP' },
    ]))
    expect((await read(income, { by: ['day'] })).rows).toEqual(expect.arrayContaining([
      { keys: { day: '2026-11-29' }, value: 3000, currency: 'GBP' },
      { keys: { day: '2026-11-30' }, value: 500, currency: 'GBP' },
    ]))
    expect((await read(income, { by: ['month', 'finance.account-kind'], from: '2026-10-01' })).rows).toEqual(expect.arrayContaining([
      { keys: { 'month': '2026-10', 'finance.account-kind': incomeAccount }, value: 900, currency: 'GBP' },
      { keys: { 'month': '2026-11', 'finance.account-kind': incomeAccount }, value: 3500, currency: 'GBP' },
    ]))
  })

  it('narrows to a production or a performance, and by account when filtered', async () => {
    expect((await read(income, { scope: { production: 'pro_medea' } })).rows).toEqual([{ keys: {}, value: 3000, currency: 'GBP' }])
    expect((await read(income, { scope: { performance: 'prf_three' }, from: '2026-10-01' })).rows).toEqual([{ keys: {}, value: 1400, currency: 'GBP' }])
    expect((await read(income, { filter: { key: 'finance.account-kind', values: [deferredAccount] } })).rows).toEqual([])
    expect(await read(income, { scope: { venue: 'ven_x' } })).toBe('unsupported')
  })

  it('gives deferred income as it stood at the period\'s end: sold for performances not yet recognised', async () => {
    const byPerformance = (await read(deferredIncome, { by: ['performance'] })).rows
    expect(byPerformance).toHaveLength(2)
    expect(byPerformance).toEqual(expect.arrayContaining([
      { keys: { performance: 'prf_two' }, value: 2000, currency: 'GBP' },
      { keys: { performance: 'prf_three' }, value: -900, currency: 'GBP' },
    ]))
    expect((await read(deferredIncome, { to: '2026-11-26', by: ['production'] })).rows).toEqual(expect.arrayContaining([
      { keys: { production: 'pro_medea' }, value: 5000, currency: 'GBP' },
      { keys: { production: 'pro_panto' }, value: -400, currency: 'GBP' },
    ]))
  })

  it('names each account as a breakdown, and offers the Per-show finance report', async () => {
    const values = await inContext(() => accountKind.values())
    expect(values).toEqual(expect.arrayContaining([{ value: incomeAccount, label: 'Ticket income' }, { value: deferredAccount, label: 'Deferred ticket income' }]))
    await setModule('reports', true)
    const reports = await inContext(() => usePoint<{ figures: string[], breakdown: string, scope: string }>('reports.report'))
    expect(reports.find(r => r.id === 'finance.per-show')?.value).toMatchObject({ scope: 'production', breakdown: 'finance.account-kind', figures: ['finance.income', 'finance.deferred-income'] })
  })
})
