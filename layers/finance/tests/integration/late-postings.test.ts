// A posting dated into a period already closed is filed in the next open one (ruling 1): a range of
// whole periods selects by the period each posting was filed in, any other range by when it was recorded.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, setClock } from '#kit'
import { ensureSystemAccounts, entryCounts, entryRows, ledgerRangeOf, postEntries, taxTotals } from '../../server/services'
import { closePeriod } from '../../server/close'
import { exportRows } from '../../server/reports'
import { vatReport } from '../../server/vat'
import { inContext, rows, setModule } from '../../../../tests/integration/helpers'

const DEC_10 = Date.UTC(2026, 11, 10, 12) // not-policy: a test's moment
const OCT_15 = Date.UTC(2026, 9, 15, 12) // not-policy: a test's moment
const OCT_20 = Date.UTC(2026, 9, 20, 12) // not-policy: a test's moment

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
const set = (key: string, value: unknown) => commit(unit => changeSetting(unit.view(), key, value, { reason: 'test', confirm: true }))
const sale = (key: string, net: number, vat: number, at: number) => commit(unit => postEntries(unit.view(), {
  key,
  source: { module: 'payments', type: 'payments.thing', id: key },
  kind: 'transfer',
  occurredAt: at,
  entries: [
    { account: { key: 'tickets.deferred' }, amountMinor: net + vat, forModule: 'tickets' },
    { account: { key: 'tickets.income' }, amountMinor: -net, forModule: 'tickets', taxCode: 'standard', taxMinor: -vat },
    { account: { key: 'finance.vat-output' }, amountMinor: -vat, forModule: 'finance' },
  ],
}))
const keysIn = async (from: string, to: string) => {
  const found = await inContext(async () => entryRows(await ledgerRangeOf(from, to), { limit: 100 }))
  return [...new Set(found.map(r => `${r.source.id} ${new Date(r.occurredAt).toISOString().slice(0, 10)}`))]
}
const countIn = async (from: string, to: string) => (await inContext(async () => entryCounts(await ledgerRangeOf(from, to)))).reduce((n, c) => n + c.entries, 0)
const outputIn = async (from: string, to: string) => (await inContext(() => vatReport(from, to))).outputMinor

beforeAll(async () => {
  setClock(OCT_15)
  for (const id of ['finance', 'payments', 'tickets']) await setModule(id, true)
  await set('core.locale.time-zone', 'Europe/London')
  await commit(async (unit) => {
    for (const id of ['finance', 'payments', 'tickets']) await ensureSystemAccounts(unit.view(), id)
  })
  await set('finance.tax.number', 'GB123456789')
  await set('finance.tax.registered', true)
  await sale('on-time', 1000, 200, OCT_15)
  setClock(DEC_10)
  for (const p of await rows<{ id: string }>("SELECT id FROM finance_periods WHERE ends_on < '2026-11-01' ORDER BY starts_on")) await commit(unit => closePeriod(unit.view(), p.id))
  await sale('late', 500, 100, OCT_20)
})

describe('a posting dated into a closed period (ruling 1)', () => {
  it('is filed in the next open period', async () => {
    expect(await rows('SELECT f.label FROM finance_postings p JOIN finance_periods f ON f.id = p.period_id WHERE p.idempotency_key = ?', 'late')).toEqual([{ label: expect.stringContaining('Nov') }])
  })

  it('goes out once in a whole-period export, in the period it was filed in, with its true date', async () => {
    expect(await keysIn('2026-10-01', '2026-10-31')).toEqual(['on-time 2026-10-15'])
    expect(await keysIn('2026-11-01', '2026-11-30')).toEqual(['late 2026-10-20'])
    expect(await keysIn('2026-10-01', '2026-11-30')).toEqual(['on-time 2026-10-15', 'late 2026-10-20'])
    expect(await countIn('2026-10-01', '2026-10-31')).toBe(3)
    expect(await countIn('2026-11-01', '2026-11-30')).toBe(3)
  })

  it('selects by when it was recorded when the range is not whole periods (FIN-W1)', async () => {
    expect(await keysIn('2026-10-10', '2026-10-25')).toEqual(['on-time 2026-10-15'])
    expect(await keysIn('2026-12-06', '2026-12-20')).toEqual(['late 2026-10-20'])
    expect(await outputIn('2026-10-10', '2026-10-25')).toBe(200)
    expect(await outputIn('2026-12-06', '2026-12-20')).toBe(100)
  })

  it('counts its VAT in the return for the period it was filed in, not the closed one', async () => {
    expect(await outputIn('2026-10-01', '2026-10-31')).toBe(200)
    expect(await outputIn('2026-11-01', '2026-11-30')).toBe(100)
    expect((await inContext(async () => taxTotals(await ledgerRangeOf('2026-11-01', '2026-11-30')))).find(t => t.vatAccount === 'output')).toMatchObject({ taxMinor: 0, amountMinor: -100 })
  })

  it('appears in Finance\'s own export for the period it was filed in', async () => {
    const november = await inContext(async () => exportRows(await ledgerRangeOf('2026-11-01', '2026-11-30')))
    expect([...new Set(november.map(r => `${r.source} ${r.date}`))]).toEqual(['payments.thing:late 2026-10-20'])
  })
})
