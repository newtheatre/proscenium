// Openings left open close themselves (BAR-21; T-I16): a stale opening is closed and its opener told,
// one with a payment in hand or an open floating tab is left and counted for the console home, and
// a second run changes nothing more.
import { env } from 'cloudflare:test'
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { inContext, person, rows, setModule } from '../../../../tests/integration/helpers'
import closeOpenings from '../../server/tasks/close-openings'
import openingsHeld from '../../server/contributions/core.count/openings-held'
import standardListener from '../../server/listeners/standard-price-list'
import { addCategory, addOutlet, addProduct } from '../../server/catalogue'

const HOUR = 3_600_000 // not-policy: a test's hour
const NOW = Date.UTC(2026, 10, 30, 12) // not-policy: a test's moment
const opener = person(['bar.sale.sell'])
const manager = person(['bar.opening.manage'])

async function commit<T>(fn: (unit: ReturnType<typeof createUnit>) => Promise<T>): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit)
    await unit.commit()
    return out
  })
}
const run = () => inContext(() => (closeOpenings as unknown as () => Promise<void>)(), { kind: 'job' } as never)
const state = async (id: string) => (await rows<{ state: string }>('SELECT state FROM bar_openings WHERE id = ?', id))[0]!.state
const told = () => rows<{ subject_id: string }>("SELECT subject_id FROM core_notifications WHERE type_key = 'bar.opening-closed' ORDER BY subject_id")

let variant = ''
async function opening(name: string, openedAt: number, lastSale: number | null, held = false) {
  const outlet = await commit(async unit => addOutlet(unit.view(), { name, kind: 'bar' }))
  const id = newId('bopn')
  await env.DB.prepare("INSERT INTO bar_openings (id, outlet_id, operating_day, state, opened_by, opened_at, created_at, updated_at) VALUES (?, ?, '2026-11-29', 'open', ?, ?, ?, ?)")
    .bind(id, outlet, opener.accountId, openedAt, openedAt, openedAt).run()
  if (lastSale !== null) {
    const sale = newId('bsal')
    await env.DB.prepare(`INSERT INTO bar_sales (id, reference, opening_id, price_list_id, state, channel, total_minor, currency, sold_by, client_key, created_at, updated_at)
      VALUES (?, ?, ?, (SELECT id FROM bar_price_lists LIMIT 1), 'open', 'till', 0, 'GBP', ?, ?, ?, ?)`)
      .bind(sale, `B-${name.slice(0, 5).toUpperCase()}`, id, opener.accountId, newId('key'), lastSale, lastSale).run()
    if (held) {
      await env.DB.prepare(`INSERT INTO bar_sale_lines (id, sale_id, variant_id, price_id, quantity, unit_minor, amount_minor, created_at, updated_at)
        SELECT ?, ?, variant_id, id, 1, amount_minor, amount_minor, ?, ? FROM bar_prices WHERE variant_id = ? LIMIT 1`).bind(newId('bsln'), sale, lastSale, lastSale, variant).run()
      await env.DB.prepare("UPDATE bar_sales SET state = 'awaiting_payment', intent_id = 'pay_held', updated_at = ? WHERE id = ?").bind(lastSale, sale).run()
    }
  }
  return id
}

const ids = { stale: '', busy: '', young: '', held: '', tab: '' }

beforeAll(async () => {
  setClock(NOW)
  for (const id of ['finance', 'payments', 'bar']) await setModule(id, true)
  await commit(unit => changeSetting(unit.view(), 'core.locale.time-zone', 'Europe/London', { reason: 'test', confirm: true }))
  await commit(async unit => standardListener({ payload: { moduleId: 'bar' } } as any, unit.view()))
  variant = await commit(async (unit) => {
    const categoryId = addCategory(unit.view(), { name: 'Closing drinks' })
    return (await addProduct(unit.view(), { categoryId, name: 'Closing cola' }, { amountMinor: 200 }, opener.accountId!)).variantId
  })
  ids.stale = await opening('Stale bar', NOW - 13 * HOUR, NOW - 2 * HOUR)
  ids.busy = await opening('Busy bar', NOW - 13 * HOUR, NOW - HOUR / 2)
  ids.young = await opening('Young bar', NOW - 11 * HOUR, null)
  ids.held = await opening('Held bar', NOW - 13 * HOUR, NOW - 2 * HOUR, true)
  ids.tab = await opening('Tab bar', NOW - 14 * HOUR, null)
  await env.DB.prepare(`INSERT INTO bar_tabs (id, kind, realm, outlet_id, opening_id, holder_name, state, total_minor, currency, opened_by, opened_at, created_at, updated_at)
    SELECT ?, 'floating', 'audience', outlet_id, id, 'Priya', 'open', 0, 'GBP', ?, ?, ?, ? FROM bar_openings WHERE id = ?`).bind(newId('btab'), opener.accountId, NOW, NOW, NOW, ids.tab).run()
})

describe('openings left open (T-I16)', () => {
  it('closes a stale opening, voids what was left unpaid and tells the person who started it', async () => {
    expect(await inContext(() => openingsHeld.value(manager), manager)).toBe(2)
    expect(await inContext(() => openingsHeld.value(opener), opener)).toBe(0)
    await run()
    expect(await state(ids.stale)).toBe('closed')
    expect(await rows('SELECT state FROM bar_sales WHERE opening_id = ?', ids.stale)).toEqual([{ state: 'void' }])
    expect(await told()).toEqual([{ subject_id: ids.stale }])
  })

  it('leaves one too young, one sold from in the last hour, and those held by a payment or a floating tab', async () => {
    for (const id of [ids.busy, ids.young, ids.held, ids.tab]) expect(await state(id)).toBe('open')
  })

  it('changes nothing more when run again', async () => {
    await run()
    expect(await told()).toEqual([{ subject_id: ids.stale }])
    expect(await rows("SELECT count(*) AS n FROM bar_openings WHERE state = 'closed'")).toEqual([{ n: 1 }])
  })
})
