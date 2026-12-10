// Bar tabs (tab 3, "Bar tabs"; BAR-24): a running bill under a name. Opening a floating tab and
// charging a basket to one; the charge moves stock at once and posts nothing, because income is
// posted when the tab is paid. A charged sale is awaiting_payment with its tab and no intent.
import type { z } from 'zod'
import { all, can, first, moneyFormatter, moneyInWords, newId, nowMs, refuse, requireAbility, useContext, useSetting, type UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { accountLabel, addressDigest, ageStatus, canonicalAccount, holdersOf } from '#modules/core'
import type { openTabInput } from './input'
import { ensureOpening } from './openings'
import { recordChecked, writeBasket, type WrittenBasket } from './selling'
import { moveForBasket, writeMovements } from './stock'

export interface TabRow { id: string, kind: 'staff' | 'floating', name: string | null, state: string, totalMinor: number, limitMinor: number | null, currency: string, sales: number, openedAt: number }

export async function requireTabs(): Promise<void> {
  if (!await useSetting('bar.tabs.enabled')) refuse('bar.tabs.off', 'Bar tabs are switched off.', { status: 409, remedy: 'Ask a bar manager to switch them on in the bar\'s settings.' })
}

/** The limit a new tab copies: the setting, or none when it is 0. */
async function limitFor(kind: 'staff' | 'floating'): Promise<number | null> {
  const limit = await useSetting(kind === 'staff' ? 'bar.tabs.staff-limit' : 'bar.tabs.limit') as number
  return limit > 0 ? limit : null
}

/** The key name the bar's receipt digests are made under, here and in Identity's matching. */
export const RECEIPT_KEY = 'bar.tab-receipt'

export const NOT_HERE = { code: 'bar.tab.not-here', reason: 'Bar tabs are kept and paid at a bar till, not at the box office desk.', remedy: 'Open, add to or settle the tab at the bar.' }
export const TAB_NOT_OPEN = { code: 'bar.tab.not-open', reason: 'This tab is being paid, or has closed.', remedy: 'Refresh, and choose a tab that is open.' }
const NOT_HOLDER = { code: 'bar.tab.not-holder', reason: 'This person may not have a staff tab.', remedy: 'Ask whoever manages roles to give them the bar tab ability.' }
const HOLDER_LOST = { code: 'bar.tab.holder-lost', reason: 'This person no longer holds a staff tab, so nothing more can go on it.', remedy: 'Take payment for this sale now, and settle the tab as it stands.' }
const mayHold = async (accountId: string) => (await holdersOf('bar.tab.hold')).includes(await canonicalAccount(accountId))
// Asked of the holder's own grants, as if they were here: only whether they still hold the ability.
const stillHolds = async (accountId: string) => (await can({ kind: 'person', accountId: await canonicalAccount(accountId), assurance: 'strong', reassertedAt: nowMs() }, 'bar.tab.hold')).allowed
const NAME_TAKEN = { code: 'bar.tab.name-taken', reason: 'A tab is already open under that name here.', remedy: 'Add to that tab, or give this one another name.' }

/** A receipt address as the bar keeps it: normalised, with the core's digest that outlives it (BAR-28). */
export async function receiptAddress(email: string | undefined): Promise<{ address: string | null, digest: string | null }> {
  if (!email) return { address: null, digest: null }
  return { address: email.trim().toLowerCase(), digest: await addressDigest(email, RECEIPT_KEY) }
}

/** Opens a floating tab under a name at an outlet, starting the outlet's opening if it is not trading. */
export async function openFloatingTab(unit: UnitView, input: z.infer<typeof openTabInput>): Promise<TabState> {
  await requireTabs()
  const { actor } = useContext()
  await requireAbility(actor, 'bar.tab.open', ['bar.outlet', input.outletId])
  const outlet = await first<{ kind: string }>('SELECT kind FROM bar_outlets WHERE id = ? AND active = 1', input.outletId)
  if (!outlet) refuse('bar.outlet.unknown', 'That outlet is not selling.', { status: 409, remedy: 'Choose another outlet.' })
  if (outlet!.kind === 'desk') refuse(NOT_HERE.code, NOT_HERE.reason, { status: 409, remedy: NOT_HERE.remedy })
  const at = nowMs()
  const tab = await newTab('floating', input.outletId, null)
  const email = await receiptAddress(input.email)
  await ensureOpening(unit, input.outletId, { by: actor.accountId ?? null, at })
  unit.add({
    sql: `INSERT INTO bar_tabs (id, kind, realm, outlet_id, opening_id, holder_name, holder_email, holder_email_digest, state, limit_minor, total_minor, currency, opened_by, opened_at, created_at, updated_at)
          SELECT ?, 'floating', 'audience', o.outlet_id, o.id, ?, ?, ?, 'open', ?, 0, ?, ?, ?, ?, ? FROM bar_openings o
           WHERE o.outlet_id = ? AND o.state = 'open'
             AND NOT EXISTS (SELECT 1 FROM bar_tabs t WHERE t.outlet_id = o.outlet_id AND t.kind = 'floating' AND t.state IN ('open', 'settling') AND lower(t.holder_name) = lower(?))`,
    params: [tab.id, input.name, email.address, email.digest, tab.limit_minor, tab.currency, actor.accountId, at, at, at, input.outletId, input.name],
  }).expect(1, NAME_TAKEN)
  unit.audit({ action: 'create', record: ['bar.tab', tab.id], detail: { kind: 'floating', outletId: input.outletId } })
  return tab
}

/**
 * Ruling 16: "Open and add" opens a floating tab and charges the basket to it in one batch, so a
 * refused charge opens nothing.
 */
export async function openAndCharge(unit: UnitView, input: z.infer<typeof openTabInput>): Promise<{ id: string, totalMinor?: number }> {
  const tab = await openFloatingTab(unit, input)
  if (input.basket === undefined) return { id: tab.id }
  const basket = await writeBasket(unit, input.basket)
  if (basket.outletId !== input.outletId) refuse('bar.tab.other-outlet', 'That tab belongs to another outlet.', { status: 409, remedy: 'Choose a tab opened here.' })
  return { id: tab.id, totalMinor: (await putOnTab(unit, tab, basket, false)).totalMinor }
}

const NOT_EMPTY = { code: 'bar.tab.not-empty', reason: 'This tab owes something, or has closed.', remedy: 'Settle it, or ask a bar manager to write it off.' }

/**
 * Ruling 16: a floating tab that owes nothing, such as one whose drinks were all taken off, is closed by whoever may open tabs there.
 * Like settling, it takes nothing new on, so it works with tabs switched off (ruling 15).
 */
export async function closeEmptyTab(unit: UnitView, tabId: string): Promise<void> {
  const { actor } = useContext()
  const tab = await first<{ outletId: string | null }>("SELECT outlet_id AS outletId FROM bar_tabs WHERE id = ? AND kind = 'floating'", tabId)
  if (!tab) refuse('core.not-found', 'There is no such tab.', { status: 404 })
  await requireAbility(actor, 'bar.tab.open', ['bar.outlet', tab!.outletId!])
  const at = nowMs()
  // The life cycle reaches settled through settling, so the tab passes through it in the same batch.
  unit.add({
    sql: `UPDATE bar_tabs SET state = 'settling', updated_at = ? WHERE id = ? AND state = 'open' AND total_minor = 0
            AND NOT EXISTS (SELECT 1 FROM bar_sales WHERE tab_id = ? AND state = 'awaiting_payment')`,
    params: [at, tabId, tabId],
  }).expect(1, NOT_EMPTY)
  unit.add({ sql: "UPDATE bar_tabs SET state = 'settled', closed_by = ?, closed_at = ?, updated_at = ? WHERE id = ? AND state = 'settling' AND total_minor = 0", params: [actor.accountId ?? null, at, at, tabId] })
  unit.audit({ action: 'state', record: ['bar.tab', tabId], detail: { to: 'settled', totalMinor: 0 } })
}

/** Settling pays every sale on a tab in one set, so a tab takes no more sales than one set may hold (part 3). */
export async function refuseFull(tabId: string): Promise<void> {
  const cap = await useSetting('core.units.set-rows-limit') as number
  const held = await first<{ n: number }>("SELECT count(*) AS n FROM bar_sales WHERE tab_id = ? AND state <> 'void'", tabId)
  if ((held?.n ?? 0) >= cap) refuse('bar.tab.full', `This tab already has ${cap} sales, as many as one payment can settle.`, { status: 409, remedy: 'Settle this tab and open a new one.' })
}

export interface TabState { id: string, kind: 'staff' | 'floating', state: string, outlet_id: string | null, holder_account: string | null, total_minor: number, limit_minor: number | null, currency: string }

const TAB_STATE = 'SELECT id, kind, state, outlet_id, holder_account, total_minor, limit_minor, currency FROM bar_tabs'
export const tabState = (tabId: string) => first<TabState>(`${TAB_STATE} WHERE id = ?`, tabId)

/** A tab about to be opened, open and empty, with the limit and currency it copies. */
async function newTab(kind: 'staff' | 'floating', outletId: string | null, holder: string | null): Promise<TabState> {
  return { id: newId('btab'), kind, state: 'open', outlet_id: outletId, holder_account: holder, total_minor: 0, limit_minor: await limitFor(kind), currency: await useSetting('core.locale.currency') as string }
}

// Guards a change to an open tab on its statements (0004, 0005): a tab no longer open, or owing other
// than the total shown, refuses saying which, with the total shown.
export async function guardShownTotal(unit: UnitView, tab: { id: string, currency: string }, shownMinor: number, at: number): Promise<void> {
  unit.add({ sql: "UPDATE bar_tabs SET updated_at = ? WHERE id = ? AND state = 'open'", params: [at, tab.id] }).expect(1, TAB_NOT_OPEN)
  const shown = await moneyInWords(shownMinor, tab.currency)
  unit.add({ sql: 'UPDATE bar_tabs SET updated_at = ? WHERE id = ? AND total_minor = ?', params: [at, tab.id, shownMinor] })
    .expect(1, { code: 'bar.tab.total-changed', reason: `The tab no longer owes ${shown}: something was added to it or taken off it.`, remedy: 'Look at the tab again.' })
}

/** Refuses a total the person was not shown, quoting both (0004, 0005). */
export async function refuseOtherTotal(tab: { total_minor: number, currency: string }, shownMinor: number, remedy: string): Promise<void> {
  if (tab.total_minor === shownMinor) return
  refuse('bar.tab.total-changed', `The tab owes ${await moneyInWords(tab.total_minor, tab.currency)} now, not ${await moneyInWords(shownMinor, tab.currency)}.`, { status: 409, remedy })
}

/**
 * Charges the till's basket to a tab, in one batch: the sale is written with its lines and moved to
 * the tab, its age check recorded and its stock taken. A charge past the limit is refused with both figures.
 */
export async function chargeToTab(unit: UnitView, tabId: string, value: unknown): Promise<{ saleId: string, totalMinor: number }> {
  await requireTabs()
  const tab = await tabState(tabId)
  if (!tab) refuse('core.not-found', 'There is no such tab.', { status: 404 })
  if (tab!.state !== 'open') refuse(TAB_NOT_OPEN.code, TAB_NOT_OPEN.reason, { status: 409, remedy: TAB_NOT_OPEN.remedy })
  await refuseFull(tabId)
  const { actor } = useContext()
  const basket = await writeBasket(unit, value)
  await requireAbility(actor, 'bar.tab.open', ['bar.outlet', basket.outletId])
  // A staff tab is charged at any bar till; a floating one only where it was opened, never at the desk.
  if (tab!.kind === 'floating' && tab!.outlet_id !== basket.outletId)
    refuse('bar.tab.other-outlet', 'That tab belongs to another outlet.', { status: 409, remedy: 'Choose a tab opened here.' })
  if (await first("SELECT 1 FROM bar_outlets WHERE id = ? AND kind = 'desk'", basket.outletId)) refuse(NOT_HERE.code, NOT_HERE.reason, { status: 409, remedy: NOT_HERE.remedy })
  if (tab!.kind === 'staff' && !await stillHolds(tab!.holder_account!)) refuse(HOLDER_LOST.code, HOLDER_LOST.reason, { status: 409, remedy: HOLDER_LOST.remedy })
  return await putOnTab(unit, tab!, basket, false)
}

/** The written basket goes on the tab, in its batch: the limit on the statement, the stock and the age check. */
export async function putOnTab(unit: UnitView, tab: TabState, basket: WrittenBasket, selfServed: boolean): Promise<{ saleId: string, totalMinor: number }> {
  const { actor } = useContext()
  const after = tab.total_minor + basket.totalMinor
  const say = await moneyFormatter(tab.currency)
  const over = { code: 'bar.tab.over-limit', reason: `This would take the tab to ${say(after)}. Its limit is ${say(tab.limit_minor ?? 0)}.`, remedy: 'Settle the tab, or ask a bar manager to raise its limit.' }
  if (tab.limit_minor !== null && after > tab.limit_minor) refuse(over.code, over.reason, { status: 409, remedy: over.remedy })
  await refuseUnderEighteen(tab, basket, selfServed)
  const at = nowMs()
  unit.add({
    sql: `UPDATE bar_sales SET state = 'awaiting_payment', tab_id = ?, self_served = ?, updated_at = ? WHERE id = ? AND state = 'open' AND total_minor = ?
            AND EXISTS (SELECT 1 FROM bar_tabs t WHERE t.id = ? AND t.state = 'open' AND (t.limit_minor IS NULL OR t.total_minor + ? <= t.limit_minor))`,
    params: [tab.id, selfServed ? 1 : 0, at, basket.saleId, basket.totalMinor, tab.id, basket.totalMinor],
  }).expect(1, over)
  await moveForBasket(unit, basket, actor.accountId!, at)
  recordChecked(unit, basket, actor.accountId ?? null, at)
  unit.audit({ action: 'create', record: ['bar.sale', basket.saleId], detail: { outletId: basket.outletId, totalMinor: basket.totalMinor, tabId: tab.id, selfServed } })
  return { saleId: basket.saleId, totalMinor: after }
}

/** BAR-61 (R3-25): a staff tab's holder under 18 on the operating day is never charged for a restricted drink. */
async function refuseUnderEighteen(tab: TabState, basket: WrittenBasket, selfServed: boolean): Promise<void> {
  if (tab.kind !== 'staff' || !basket.restricted || !tab.holder_account) return
  if (await ageStatus(tab.holder_account) !== 'under-18') return
  const reason = selfServed ? 'Drinks that need an age check can\'t go on your tab, as you\'re under 18.' : 'Drinks that need an age check can\'t go on this tab, as its holder is under 18.'
  refuse('bar.tab.under-18', reason, { status: 409, remedy: 'Soft drinks and snacks can still go on it.' })
}

const TAB_ROW = `SELECT t.id, t.kind, t.holder_name AS name, t.state, t.total_minor AS totalMinor, t.limit_minor AS limitMinor, t.currency, t.opened_at AS openedAt,
    (SELECT count(*) FROM bar_sales s WHERE s.tab_id = t.id AND s.state <> 'void') AS sales FROM bar_tabs t`

/** The floating tabs open at an outlet's opening, for the till, oldest first. */
export async function tabsAt(outletId: string): Promise<TabRow[]> {
  return await all<TabRow>(
    `${TAB_ROW} WHERE t.outlet_id = ? AND t.kind = 'floating' AND t.state IN ('open', 'settling') ORDER BY t.opened_at, t.id`,
    outletId,
  )
}

const NOT_ON_TAB = { code: 'bar.tab.not-on-tab', reason: 'This sale is not on an open tab.', remedy: 'Refresh the sale: its tab may be being paid, or closed.' }

/** Takes a sale off an open tab (BAR-25): it is void and what it took goes back to stock, in one batch. */
export async function takeOff(unit: UnitView, saleId: string): Promise<void> {
  const { actor } = useContext()
  await requireAbility(actor, 'bar.sale.void-any', ['bar.sale', saleId])
  const at = nowMs()
  unit.add({
    sql: `UPDATE bar_sales SET state = 'void', voided_at = ?, updated_at = ? WHERE id = ? AND state = 'awaiting_payment'
            AND EXISTS (SELECT 1 FROM bar_tabs t WHERE t.id = bar_sales.tab_id AND t.state = 'open')`,
    params: [at, at, saleId],
  }).expect(1, NOT_ON_TAB)
  const taken = await all<{ id: string, item: string, location: string, quantity: number, line: string }>(
    `SELECT m.id, m.stock_item_id AS item, m.location_id AS location, m.quantity, m.source_id AS line FROM bar_stock_movements m
      WHERE m.kind = 'sale' AND m.source_type = 'bar.sale-line' AND m.source_id IN (SELECT id FROM bar_sale_lines WHERE sale_id = ?) ORDER BY m.id`,
    saleId,
  )
  writeMovements(unit, taken.map(m => ({ itemId: m.item, locationId: m.location, kind: 'sale_reversal' as const, quantity: -m.quantity, sourceType: 'bar.sale-line', sourceId: m.line, key: `bar:take-off:${m.id}`, by: actor.accountId ?? null })), at)
  unit.audit({ action: 'state', record: ['bar.sale', saleId], detail: { to: 'void', takenOffTab: true } })
}

/** Open staff tabs whose name contains the words typed, for the till's "Staff tabs" (part 6): names only, no account is read. */
export async function staffTabsNamed(words: string): Promise<TabRow[]> {
  return await all<TabRow>(
    `${TAB_ROW} WHERE t.kind = 'staff' AND t.state IN ('open', 'settling') AND lower(t.holder_name) LIKE ?
      ORDER BY lower(t.holder_name), t.id LIMIT 20`, // not-policy: a short list to pick from
    `%${words.toLowerCase()}%`,
  )
}

/**
 * The live staff tab of a person who may hold one, opened now if they have none (part 3: it opens
 * itself on the first charge). Opened at no outlet, under the name the site knows them by. `checked`
 * when the caller has already required bar.tab.hold of the holder themselves.
 */
export async function staffTabOf(unit: UnitView, accountId: string, holding: 'checked' | 'ask' = 'ask'): Promise<TabState> {
  await requireTabs()
  const holder = await canonicalAccount(accountId)
  const live = await first<TabState>(`${TAB_STATE} WHERE kind = 'staff' AND state IN ('open', 'settling') AND holder_account IN (${accountScopeSql('?1')})`, holder)
  if (holding === 'ask' && !await mayHold(holder)) refuse(NOT_HOLDER.code, NOT_HOLDER.reason, { status: 409, remedy: NOT_HOLDER.remedy })
  if (live) return live
  const { actor } = useContext()
  const at = nowMs()
  const tab = await newTab('staff', null, holder)
  unit.add({
    sql: `INSERT INTO bar_tabs (id, kind, realm, holder_name, holder_account, state, limit_minor, total_minor, currency, opened_by, opened_at, created_at, updated_at)
          VALUES (?, 'staff', 'members', ?, ?, 'open', ?, 0, ?, ?, ?, ?, ?)`,
    params: [tab.id, await accountLabel(holder), holder, tab.limit_minor, tab.currency, actor.accountId ?? holder, at, at, at],
  })
  unit.audit({ action: 'create', record: ['bar.tab', tab.id], detail: { kind: 'staff' }, subject: holder })
  return tab
}
