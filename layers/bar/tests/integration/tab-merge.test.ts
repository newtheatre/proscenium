// Staff tabs when accounts merge (BAR-27; T-I36): the merged-away live staff tab is joined to the
// survivor's, no sale changes its tab, settling the survivor's pays both once; the step waits while
// either is being paid and changes nothing run twice; undo reopens, or closes the joined tab the
// way the survivor's closed, and tabs that followed it go back to it.
import { env } from 'cloudflare:test'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { NOT_YET, changeSetting, createUnit, fact, newId, setAccessProvider, setClock, type MergeRef, type UnitView } from '#kit'
import { ensureVocabularies } from '../../../core/server/vocabularies/service'
import { attest, openSession } from '../../../payments/server/services'
import { call, inContext, person, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import tillSalePost from '../../../payments/server/api/payments/till/sale.post'
import chargePost from '../../server/api/bar/tabs/[id]/charge.post'
import writeOffPost from '../../server/api/bar/tabs/[id]/write-off.post'
import standardListener from '../../server/listeners/standard-price-list'
import { addCategory, addOutlet, addProduct } from '../../server/catalogue'
import { joinStaffTabs, unjoinStaffTabs } from '../../server/tab-merge'
import { tabRecord } from '../../server/tab-records'

const DAY = 86_400_000 // not-policy: a test's day
const NOW = Date.UTC(2026, 10, 30, 19) // not-policy: a test's moment
const handle = server({
  'POST /api/payments/till/sale': tillSalePost,
  'POST /api/bar/tabs/:id/charge': chargePost,
  'POST /api/bar/tabs/:id/write-off': writeOffPost,
})
const seller = person(['payments.session.open', 'payments.attempt.attest', 'bar.sale.sell', 'bar.tab.open'], { reassertedAt: NOW })
const manager = person(['bar.tab.write-off'], { reassertedAt: NOW })

async function run<T>(fn: (unit: UnitView) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit.view())
    await unit.commit()
    return out
  })
}
async function send(path: string, body: unknown, actor = seller) {
  const response = await call(handle, 'POST', path, { actor, body, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as any }
}

const cash = newId('ppa')
const s = { outlet: '', crisps: '', reason: '' }
const joinedTo = async (id: string) => (await inContext(() => tabRecord(manager, id), manager)).tab.joinedTo
const tab = async (id: string) => (await rows<{ state: string, total_minor: number, joined_to: string | null, holder_account: string, part_id: string | null }>('SELECT state, total_minor, joined_to, holder_account, part_id FROM bar_tabs WHERE id = ?', id))[0]!
const charge = (tabId: string, quantity: number) =>
  send(`/api/bar/tabs/${tabId}/charge`, { outletId: s.outlet, clientKey: newId('key'), lines: [{ variantId: s.crisps, quantity }], expectedTotalMinor: 100 * quantity })
const settle = async (tabId: string, total: number) => {
  const made = await send('/api/payments/till/sale', { panels: [{ basket: 'bar', input: { outletId: s.outlet, tabId, expectedTotalMinor: total } }] })
  expect(made.status, JSON.stringify(made.body)).toBe(200)
  await inContext(() => attest({ intentId: made.body.intentId, providerAccountId: cash, method: 'cash' }), seller)
}

async function holder(name: string): Promise<string> {
  const id = newId('acc')
  await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, ?, 'staff', ?)").bind(id, name, NOW).run()
  return id
}
/** A live staff tab for the account, with `quantity` crisps on it. */
async function staffTab(accountId: string, quantity: number): Promise<string> {
  const id = newId('btab')
  await env.DB.prepare(`INSERT INTO bar_tabs (id, kind, realm, holder_name, holder_account, state, total_minor, limit_minor, currency, opened_by, opened_at, created_at, updated_at)
    VALUES (?, 'staff', 'members', 'Holder', ?, 'open', 0, 3000, 'GBP', ?, ?, ?, ?)`).bind(id, accountId, accountId, NOW - DAY, NOW - DAY, NOW - DAY).run()
  if (quantity) expect((await charge(id, quantity)).status).toBe(200)
  return id
}
async function merge(survivorId: string, mergedAccountId: string): Promise<MergeRef> {
  const id = newId('mrg')
  await rows('UPDATE core_accounts SET merged_into_id = ? WHERE id = ?', survivorId, mergedAccountId)
  await rows('INSERT INTO core_account_merges (id, survivor_id, merged_account_id, started_by, performed_by, performed_at, undo_until) VALUES (?, ?, ?, \'staff\', ?, ?, ?)', id, survivorId, mergedAccountId, survivorId, NOW, NOW + 30 * DAY)
  return { mergeId: id, survivorId, mergedAccountId }
}
// The core's move and its undo, for the one move column: holder_account.
const move = (ref: MergeRef) => rows('UPDATE bar_tabs SET holder_account = ? WHERE holder_account = ?', ref.survivorId, ref.mergedAccountId)
const putBack = (ref: MergeRef, ...ids: string[]) => rows(`UPDATE bar_tabs SET holder_account = ? WHERE id IN (${ids.map(() => '?').join(', ')})`, ref.mergedAccountId, ...ids)
const join = (ref: MergeRef) => run(unit => joinStaffTabs(unit, ref))
const unjoin = (ref: MergeRef) => run(unit => unjoinStaffTabs(unit, ref))

afterAll(() => setAccessProvider(testAccess))
beforeAll(async () => {
  // Every holder here may hold a staff tab (ruling 17 refuses charges to anyone who may not).
  setAccessProvider({ ...testAccess, grants: async actor => actor.grants?.length ? actor.grants : [{ ability: 'bar.tab.hold', via: 'role' }] as never })
  setClock(NOW)
  for (const id of ['finance', 'payments', 'bar']) await setModule(id, true)
  await env.DB.prepare("INSERT INTO payments_provider_accounts (id, provider, label, channels, mode, active, created_at, updated_at) VALUES (?, 'cash', 'Cash', '[\"desk\"]', 'live', 1, ?, ?)").bind(cash, NOW, NOW).run()
  await run(async (unit) => {
    await standardListener({ payload: { moduleId: 'finance' } } as any, unit)
    await standardListener({ payload: { moduleId: 'bar' } } as any, unit)
  })
  await run(async (unit) => {
    const categoryId = addCategory(unit, { name: 'Merge snacks' })
    s.crisps = (await addProduct(unit, { categoryId, name: 'Merge crisps' }, { amountMinor: 100 }, seller.accountId!)).variantId
    s.outlet = addOutlet(unit, { name: 'Merge bar', kind: 'bar' })
  })
  await run(unit => changeSetting(unit, 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  await run(unit => changeSetting(unit, 'bar.tabs.enabled', true, { reason: 'test' }))
  await run(unit => openSession(unit, { accountId: seller.accountId!, pointLabel: 'Bar', floatMinor: 0 }))
  const { ensureSystemAccounts } = await import('../../../finance/server/ledger')
  await run(unit => ensureSystemAccounts(unit, 'bar'))
  await inContext(() => ensureVocabularies())
  s.reason = (await rows<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'bar.write-off-reason' AND slug = 'left-unpaid'"))[0]!.id
})

describe('merging two accounts with a staff tab each (T-I36)', () => {
  const a = { kept: '', absorbed: '', earlier: '', ref: undefined as unknown as MergeRef }

  it('joins the merged-away tab to the survivor\'s, carrying its total and moving no sale', async () => {
    const [survivor, merged, older] = [await holder('Sam Kept'), await holder('Sam Old'), await holder('Sam Older')]
    a.kept = await staffTab(survivor, 3)
    a.absorbed = await staffTab(merged, 2)
    // An earlier merge joined a third tab to the one now being absorbed.
    a.earlier = await staffTab(older, 1)
    const earlier = await merge(merged, older)
    expect(await join(earlier)).toBeUndefined()
    await move(earlier)
    expect(await tab(a.absorbed)).toMatchObject({ state: 'open', total_minor: 300 })

    a.ref = await merge(survivor, merged)
    const sales = await rows('SELECT id, tab_id FROM bar_sales WHERE tab_id IN (?, ?, ?) ORDER BY id', a.kept, a.absorbed, a.earlier)
    await join(a.ref)
    await join(a.ref)
    await move(a.ref)
    expect(await tab(a.absorbed)).toMatchObject({ state: 'joined', joined_to: a.kept, total_minor: 200, holder_account: survivor })
    expect(await tab(a.earlier)).toMatchObject({ state: 'joined', joined_to: a.kept, total_minor: 100 })
    expect(await tab(a.kept)).toMatchObject({ state: 'open', total_minor: 600 })
    expect(await rows('SELECT id, tab_id FROM bar_sales WHERE tab_id IN (?, ?, ?) ORDER BY id', a.kept, a.absorbed, a.earlier)).toEqual(sales)
    expect(await rows("SELECT count(*) AS n FROM bar_tabs WHERE kind = 'staff' AND state = 'open' AND holder_account = ?", survivor)).toEqual([{ n: 1 }])
    expect(await inContext(() => fact('bar.tab-holder', person([], { accountId: merged })))).toBeTruthy()
  })

  it('takes a charge after the merge on the survivor\'s tab, and undo reopens the joined tab with what it owes', async () => {
    expect((await charge(a.kept, 1)).status).toBe(200)
    expect(await tab(a.kept)).toMatchObject({ total_minor: 700 })
    await putBack(a.ref, a.absorbed, a.earlier)
    expect(await unjoin(a.ref)).toEqual({ notRestored: 0 })
    expect(await unjoin(a.ref)).toEqual({ notRestored: 0 })
    expect(await tab(a.absorbed)).toMatchObject({ state: 'open', joined_to: null, total_minor: 300 })
    expect(await tab(a.earlier)).toMatchObject({ state: 'joined', joined_to: a.absorbed })
    expect(await tab(a.kept)).toMatchObject({ state: 'open', total_minor: 400 })
  })

  it('leaves one tab alone, to follow the move', async () => {
    const [survivor, merged] = [await holder('Ola Kept'), await holder('Ola Old')]
    const only = await staffTab(merged, 1)
    const ref = await merge(survivor, merged)
    expect(await join(ref)).toBeUndefined()
    await move(ref)
    expect(await tab(only)).toMatchObject({ state: 'open', holder_account: survivor, total_minor: 100 })
  })

  it('waits while either tab is being paid', async () => {
    const [survivor, merged] = [await holder('Kim Kept'), await holder('Kim Old')]
    const kept = await staffTab(survivor, 1)
    const absorbed = await staffTab(merged, 1)
    const ref = await merge(survivor, merged)
    await rows("UPDATE bar_tabs SET state = 'settling' WHERE id = ?", kept)
    expect(await join(ref)).toBe(NOT_YET)
    expect(await tab(absorbed)).toMatchObject({ state: 'open' })
    await rows("UPDATE bar_tabs SET state = 'open' WHERE id = ?", kept)
    await join(ref)
    expect(await tab(absorbed)).toMatchObject({ state: 'joined', joined_to: kept })
  })
})

describe('undoing a merge once the survivor\'s tab has closed', () => {
  async function joined(name: string) {
    const [survivor, merged] = [await holder(`${name} Kept`), await holder(`${name} Old`)]
    const kept = await staffTab(survivor, 2)
    const absorbed = await staffTab(merged, 1)
    const ref = await merge(survivor, merged)
    await join(ref)
    await move(ref)
    return { kept, absorbed, ref }
  }

  it('settles the joined tab with the survivor\'s, whose payment paid both once', async () => {
    const { kept, absorbed, ref } = await joined('Lee')
    expect(await joinedTo(absorbed)).toEqual({ id: kept, name: 'Holder', state: 'open', closedAt: null })
    await settle(kept, 300)
    expect(await joinedTo(absorbed)).toMatchObject({ id: kept, state: 'settled', closedAt: expect.any(Number) })
    expect(await rows('SELECT state FROM bar_sales WHERE tab_id IN (?, ?)', kept, absorbed)).toEqual([{ state: 'paid' }, { state: 'paid' }])
    await putBack(ref, absorbed)
    expect(await unjoin(ref)).toEqual({ notRestored: 0 })
    const part = (await tab(kept)).part_id
    expect(await tab(absorbed)).toMatchObject({ state: 'settled', joined_to: null, total_minor: 100, part_id: part })
    expect(await tab(kept)).toMatchObject({ state: 'settled', total_minor: 300 })
  })

  it('writes the joined tab off with the survivor\'s reason, leaving its sales unpaid', async () => {
    const { kept, absorbed, ref } = await joined('Mo')
    expect((await send(`/api/bar/tabs/${kept}/write-off`, { reasonTermId: s.reason, expectedTotalMinor: 300 }, manager)).status).toBe(200)
    expect(await joinedTo(absorbed)).toMatchObject({ id: kept, state: 'written_off', closedAt: expect.any(Number) })
    await putBack(ref, absorbed)
    await unjoin(ref)
    expect(await tab(absorbed)).toMatchObject({ state: 'written_off', joined_to: null, total_minor: 100 })
    expect(await rows('SELECT state FROM bar_sales WHERE tab_id = ?', absorbed)).toEqual([{ state: 'awaiting_payment' }])
  })

  it('waits while the survivor\'s tab is being paid', async () => {
    const { kept, absorbed, ref } = await joined('Nia')
    await rows("UPDATE bar_tabs SET state = 'settling' WHERE id = ?", kept)
    await putBack(ref, absorbed)
    expect(await unjoin(ref)).toBe(NOT_YET)
    expect(await tab(absorbed)).toMatchObject({ state: 'joined' })
  })
})
