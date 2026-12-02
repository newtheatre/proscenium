// Paying a bar tab whole, once (BAR-25; tab 3, "Charging, settling and writing off"). The till's bar
// panel names the tab instead of a basket; preparing moves it to settling, so it takes no charges, and
// one intent with one part pays it. The money marks every sale on it, and on tabs joined to it, paid
// and returns their income in Payments' batch; a payment that ends without the money opens it again.
import { z } from 'zod'
import { all, dayInWords, first, localDate, moneyFormatter, moneyInWords, nowMs, refuse, requireAbility, useContext, type UnitView } from '#kit'
import { notifyAddress } from '#modules/core'
import type { OwnerEntry, Part, SummaryLine } from '#modules/payments'
import { incomeOf } from './income'
import { receiptEmail } from './input'
import { refunded } from './refunds'
import { receiptAddress } from './tabs'

const id = z.string().min(1).max(64) // not-policy: an id's length

/** The bar panel's value while it is settling a tab: the tab and the total the seller was shown. */
export const settleInput = z.object({ outletId: id, tabId: id, expectedTotalMinor: z.number().int().min(1), email: receiptEmail.optional() }).strict()

/** Whether a payment part, or the panel's value, is a tab's. */
export const isTab = (record: string) => record.startsWith('btab_')
export const isSettling = (value: unknown) => settleInput.safeParse(value).success

// The sales a tab pays for: its own and those of tabs joined to it.
const SALES_OF = "s.tab_id IN (SELECT ? UNION ALL SELECT j.id FROM bar_tabs j WHERE j.joined_to = ?) AND s.state = 'awaiting_payment'"

const NOT_OPEN = { code: 'bar.tab.not-open', reason: 'This tab is being paid, or has closed.', remedy: 'Choose another tab.' }
const NOT_WAITING = { code: 'bar.tab.not-waiting', reason: 'This bar tab is no longer waiting for this payment.' }

interface TabRow { id: string, kind: string, state: string, outlet_id: string | null, total_minor: number, intent_id: string | null }

/** Moves the tab to settling in the batch that makes the intent, and says it is the bar's, for its whole total. */
export async function prepareSettle(unit: UnitView, value: unknown): Promise<{ owner: { module: string, record: string }, amountMinor: number }> {
  const input = settleInput.parse(value)
  const { actor } = useContext()
  await requireAbility(actor, 'bar.sale.sell', ['bar.outlet', input.outletId])
  const outlet = await first<{ kind: string }>('SELECT kind FROM bar_outlets WHERE id = ? AND active = 1', input.outletId)
  if (!outlet || outlet.kind === 'desk') refuse('bar.tab.not-here', 'A bar tab is paid at a bar till, not at the box office desk.', { status: 409, remedy: 'Settle it at the bar.' })
  const tab = await first<TabRow>('SELECT id, kind, state, outlet_id, total_minor, intent_id FROM bar_tabs WHERE id = ?', input.tabId)
  if (!tab) refuse('core.not-found', 'There is no such tab.', { status: 404 })
  if (tab!.kind === 'floating' && tab!.outlet_id !== input.outletId) refuse('bar.tab.other-outlet', 'That tab belongs to another outlet.', { status: 409, remedy: 'Settle it at its own outlet.' })
  if (tab!.state !== 'open') refuse(NOT_OPEN.code, NOT_OPEN.reason, { status: 409, remedy: NOT_OPEN.remedy })
  if (tab!.total_minor !== input.expectedTotalMinor)
    refuse('bar.tab.total-changed', `The tab owes ${await moneyInWords(tab!.total_minor)} now, not ${await moneyInWords(input.expectedTotalMinor)}.`, { status: 409, remedy: 'Look at the tab again and settle it.' })
  if (input.email && tab!.kind !== 'floating') refuse('bar.tab.staff-receipt', 'A staff tab\'s receipt is the holder\'s own "My bar tab".', { status: 422, fields: { email: 'not-for-staff' } })
  const email = await receiptAddress(input.email)
  unit.add({
    sql: `UPDATE bar_tabs SET state = 'settling', holder_email = coalesce(?1, holder_email), holder_email_digest = coalesce(?2, holder_email_digest), updated_at = ?3
          WHERE id = ?4 AND state = 'open' AND total_minor = ?5`, // not-policy: numbered parameters
    params: [email.address, email.digest, nowMs(), tab!.id, tab!.total_minor],
  }).expect(1, NOT_OPEN)
  unit.audit({ action: 'state', record: ['bar.tab', tab!.id], detail: { to: 'settling', totalMinor: tab!.total_minor } })
  return { owner: { module: 'bar', record: tab!.id }, amountMinor: tab!.total_minor }
}

/** Puts the till's payment on the tab, so settling and releasing know it. */
export function attachSettle(unit: UnitView, tabId: string, intentId: string): void {
  unit.add({ sql: "UPDATE bar_tabs SET intent_id = ?, updated_at = ? WHERE id = ? AND state = 'settling'", params: [intentId, nowMs(), tabId] }).expect(1, NOT_OPEN)
}

/** What the tab is for, item by item across its sales, adding up to what it owes. Reads only. */
export async function settleSummary(value: unknown): Promise<{ lines: SummaryLine[], amountMinor: number }> {
  return await linesOf(settleInput.parse(value).tabId)
}

async function linesOf(tabId: string): Promise<{ lines: SummaryLine[], amountMinor: number }> {
  const lines = await all<{ item: string, quantity: number, amountMinor: number }>(
    `SELECT CASE WHEN v.name = 'Each' THEN p.name ELSE p.name || ', ' || v.name END || coalesce(' · ' || (SELECT group_concat(c.label, ', ') FROM bar_sale_line_choices c WHERE c.sale_line_id = l.id), '') AS item,
            sum(l.quantity) AS quantity, sum(l.amount_minor) AS amountMinor
       FROM bar_sale_lines l JOIN bar_sales s ON s.id = l.sale_id JOIN bar_variants v ON v.id = l.variant_id JOIN bar_products p ON p.id = v.product_id
      WHERE ${SALES_OF} GROUP BY item ORDER BY min(l.created_at), item`,
    tabId, tabId,
  )
  return {
    lines: lines.map(l => ({ label: l.quantity > 1 ? `${l.quantity} × ${l.item}` : l.item, amountMinor: l.amountMinor, quantity: l.quantity, item: l.item })),
    amountMinor: lines.reduce((sum, l) => sum + l.amountMinor, 0),
  }
}

/** The money arrived: every sale on the tab is paid and the tab settled, once; its income is returned. */
export async function settleTab(unit: UnitView, part: Part): Promise<OwnerEntry[]> {
  const tab = await first<TabRow>('SELECT id, kind, state, outlet_id, total_minor, intent_id FROM bar_tabs WHERE id = ?', part.record)
  if (!tab || tab.state !== 'settling' || tab.intent_id !== part.intentId || tab.total_minor !== part.amountMinor)
    refuse(NOT_WAITING.code, NOT_WAITING.reason, { status: 409 })
  const sales = await all<{ id: string, opening_id: string }>(`SELECT s.id, s.opening_id FROM bar_sales s WHERE ${SALES_OF} ORDER BY s.id`, tab!.id, tab!.id)
  const income = await incomeOf(SALES_OF, tab!.id, tab!.id)
  const at = nowMs()
  // The sales first, while the tab is settling, which their trigger asks; then the tab.
  unit.add({
    sql: `UPDATE bar_sales SET state = 'paid', paid_at = ?, updated_at = ? WHERE id IN (SELECT s.id FROM bar_sales s WHERE ${SALES_OF})`,
    params: [at, at, tab!.id, tab!.id],
  })
  unit.add({
    sql: "UPDATE bar_tabs SET state = 'settled', part_id = ?, closed_by = ?, closed_at = ?, updated_at = ? WHERE id = ? AND state = 'settling' AND intent_id = ? AND total_minor = ?",
    params: [part.id, useContext().actor.accountId ?? null, at, at, tab!.id, part.intentId, part.amountMinor],
  }).expect(1, NOT_WAITING)
  unit.announce('bar.sale.paid', sales.map(s => ({ payload: { saleId: s.id, openingId: s.opening_id }, record: ['bar.sale', s.id] as const })))
  unit.audit({ action: 'state', record: ['bar.tab', tab!.id], detail: { to: 'settled', totalMinor: tab!.total_minor } })
  await sendReceipt(unit, tab!.id, at)
  return income
}

/**
 * The receipt for a paid floating tab, once (BAR-28): items and total to the typed address, which is
 * then cleared in the same batch; the digest stays, for the person's own history.
 */
async function sendReceipt(unit: UnitView, tabId: string, at: number): Promise<void> {
  const tab = await first<{ email: string | null, outlet: string, currency: string }>(
    `SELECT t.holder_email AS email, o.name AS outlet, t.currency FROM bar_tabs t JOIN bar_outlets o ON o.id = t.outlet_id
      WHERE t.id = ? AND t.kind = 'floating' AND t.receipt_sent_at IS NULL`,
    tabId,
  )
  if (!tab?.email) return
  const { lines, amountMinor } = await linesOf(tabId)
  const say = await moneyFormatter(tab.currency)
  await notifyAddress(unit, 'bar.tab-receipt', {
    address: tab.email,
    variables: {
      outlet: tab.outlet,
      day: dayInWords(await localDate(at)),
      items: lines.map(l => `${l.label}: ${say(l.amountMinor)}`).join('\n'),
      total: say(amountMinor),
    },
    dedupeKey: `bar.tab-receipt:${tabId}`,
    record: ['bar.tab', tabId],
  })
  unit.add({ sql: 'UPDATE bar_tabs SET holder_email = NULL, receipt_sent_at = ?, updated_at = ? WHERE id = ? AND receipt_sent_at IS NULL', params: [at, at, tabId] })
}

/** The payment did not complete: the tab is open again, to add to or pay another way. */
export function releaseTab(unit: UnitView, part: Part): void {
  unit.add({ sql: "UPDATE bar_tabs SET state = 'open', intent_id = NULL, updated_at = ? WHERE id = ? AND state = 'settling' AND intent_id = ?", params: [nowMs(), part.record, part.intentId] })
}

/** A sale paid through the tab was refunded against the tab's part: its own reversals say which sale. */
export async function tabRefunded(unit: UnitView, part: Part, refund: { id: string, amountMinor: number, by: string | null }): Promise<OwnerEntry[]> {
  const sale = await first<{ id: string, performance_id: string | null, production_id: string | null }>(
    `SELECT s.id, o.performance_id, f.production_id FROM bar_sale_reversals r JOIN bar_sale_lines l ON l.id = r.sale_line_id JOIN bar_sales s ON s.id = l.sale_id
       JOIN bar_openings o ON o.id = s.opening_id LEFT JOIN core_performances f ON f.id = o.performance_id WHERE r.refund_id = ? LIMIT 1`,
    refund.id,
  )
  // With no lines named (Payments' own screens), the refund spreads over the tab's sales and those of tabs joined to it.
  const lines = { sql: 's.tab_id IN (SELECT ? UNION ALL SELECT j.id FROM bar_tabs j WHERE j.joined_to = ?)', params: [part.record, part.record] }
  return await refunded(unit, sale?.id ?? '', refund, { where: { productionId: sale?.production_id ?? null, performanceId: sale?.performance_id ?? null }, lines })
}
