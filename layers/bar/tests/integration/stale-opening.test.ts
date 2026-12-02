// A floating tab left open past its show night (ruling 14): the next night's first sale or tab is
// refused, naming the tabs to settle or write off; once none holds it, last night's opening closes
// in the same batch and a new one starts for tonight.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { ensureVocabularies } from '../../../core/server/vocabularies/service'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import tabsPost from '../../server/api/bar/tabs/index.post'
import chargePost from '../../server/api/bar/tabs/[id]/charge.post'
import writeOffPost from '../../server/api/bar/tabs/[id]/write-off.post'
import standardListener from '../../server/listeners/standard-price-list'
import { addCategory, addOutlet, addProduct } from '../../server/catalogue'

const DAY = 86_400_000 // not-policy: a test's day
const FRIDAY = Date.UTC(2026, 10, 27, 23, 40) // not-policy: a test's moment
const handle = server({
  'POST /api/bar/tabs': tabsPost,
  'POST /api/bar/tabs/:id/charge': chargePost,
  'POST /api/bar/tabs/:id/write-off': writeOffPost,
})
const seller = person(['bar.sale.sell', 'bar.tab.open'], { reassertedAt: FRIDAY })
const manager = person(['bar.tab.write-off', 'bar.opening.manage'], { reassertedAt: FRIDAY + DAY })

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
async function send(path: string, body: unknown, actor = seller) {
  const response = await call(handle, 'POST', path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as any }
}
const s = { outlet: '', crisps: '', reason: '' }
const openingOf = async (tabId: string) => (await rows<{ opening_id: string }>('SELECT opening_id FROM bar_tabs WHERE id = ?', tabId))[0]!.opening_id

beforeAll(async () => {
  setClock(FRIDAY)
  for (const id of ['finance', 'payments', 'bar']) await setModule(id, true)
  await commit(async unit => standardListener({ payload: { moduleId: 'bar' } } as any, unit.view()))
  await commit(async (unit) => {
    const v = unit.view()
    const categoryId = addCategory(v, { name: 'Stale snacks' })
    s.crisps = (await addProduct(v, { categoryId, name: 'Stale crisps' }, { amountMinor: 150 }, seller.accountId!)).variantId
    s.outlet = addOutlet(v, { name: 'Stale bar', kind: 'bar' })
  })
  await commit(unit => changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  await commit(unit => changeSetting(unit.view(), 'bar.tabs.enabled', true, { reason: 'test' }))
  await inContext(() => ensureVocabularies())
  s.reason = (await rows<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'bar.write-off-reason' AND slug = 'left-unpaid'"))[0]!.id
})

describe('a tab left open past its show night (ruling 14)', () => {
  it('refuses the next night\'s first tab and sale, naming the tab, then starts a new opening once it is written off', async () => {
    const left = (await send('/api/bar/tabs', { outletId: s.outlet, name: 'Hamlet company' })).body.id
    const charged = await send(`/api/bar/tabs/${left}/charge`, { outletId: s.outlet, clientKey: newId('key'), lines: [{ variantId: s.crisps, quantity: 2 }], expectedTotalMinor: 300 })
    expect(charged.status, JSON.stringify(charged.body)).toBe(200)
    const friday = await openingOf(left)

    setClock(FRIDAY + DAY)
    const tab = await send('/api/bar/tabs', { outletId: s.outlet, name: 'Saturday crew' })
    expect(tab.body).toMatchObject({ code: 'bar.opening.stale' })
    expect(tab.body.reason).toContain('Hamlet company')
    const sale = await send(`/api/bar/tabs/${left}/charge`, { outletId: s.outlet, clientKey: newId('key'), lines: [{ variantId: s.crisps, quantity: 1 }], expectedTotalMinor: 150 })
    expect(sale.body.code).toBe('bar.opening.stale')

    expect((await send(`/api/bar/tabs/${left}/write-off`, { reasonTermId: s.reason, expectedTotalMinor: 300 }, manager)).status).toBe(200)
    const tonight = await send('/api/bar/tabs', { outletId: s.outlet, name: 'Saturday crew' })
    expect(tonight.status, JSON.stringify(tonight.body)).toBe(200)
    const saturday = await openingOf(tonight.body.id)
    expect(saturday).not.toBe(friday)
    expect(await rows('SELECT id, state, operating_day FROM bar_openings WHERE id IN (?, ?) ORDER BY operating_day', friday, saturday)).toEqual([
      { id: friday, state: 'closed', operating_day: '2026-11-27' },
      { id: saturday, state: 'open', operating_day: '2026-11-28' },
    ])
    setClock(FRIDAY)
  })
})
