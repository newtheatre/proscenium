// Openings (tab 3, "An opening"): an outlet trades from its first sale until it is closed. Closing
// voids the sales still open or parked, and is refused while one is waiting for its payment, because
// that payment may still succeed.
import { all, first, moneyInWords, newId, nowMs, refuse, useSetting, type UnitView } from '#kit'
import { notify, operatingDayOf } from '#modules/core'

// The day's performance an opening trades for: the first not yet over, else the last; at the outlet's
// venue when it has a space. Null on a day with none, as for a social.
const PERFORMANCE = `(SELECT p.id FROM core_performances p
   WHERE p.operating_day = ?1 AND p.state IN ('scheduled', 'completed')
     AND p.venue_id = coalesce((SELECT c.venue_id FROM bar_outlets t JOIN core_spaces c ON c.id = t.space_id WHERE t.id = ?2), p.venue_id)
   ORDER BY p.ends_at <= ?3, CASE WHEN p.ends_at > ?3 THEN p.starts_at ELSE -p.ends_at END, p.id LIMIT 1)`

// Nothing is stored until the unit runs, so a second call in one batch (as "Open and add" makes) is answered from here.
const started = new WeakMap<UnitView, Map<string, string>>()

/**
 * What happens when last night's opening is held (week review ruling 1): a sale or tab is refused naming what
 * holds it; a self-served one is told the bar is closed, since the holder can settle nothing; a refusal is
 * recorded on last night's opening, so the register is never short.
 */
export type WhenHeld = 'refuse' | 'self' | 'record'

/**
 * Starts the outlet's opening in the batch, unless one is already trading: an outlet opens with its
 * first sale or refusal. Answers the opening's id, the one trading now or the one this batch starts.
 */
export async function ensureOpening(unit: UnitView, outletId: string, how: { by: string | null, at: number, whenHeld?: WhenHeld }): Promise<string> {
  const { by, at, whenHeld = 'refuse' } = how
  const memo = started.get(unit) ?? new Map<string, string>()
  started.set(unit, memo)
  const known = memo.get(outletId)
  if (known) return known
  const day = await operatingDayOf(at)
  const trading = await first<{ id: string, operatingDay: string }>("SELECT id, operating_day AS operatingDay FROM bar_openings WHERE outlet_id = ? AND state = 'open'", outletId)
  // Ruling 14: a show night's opening never trades into the next; it closes first, or names what holds it.
  const stale = trading && trading.operatingDay < day
  if (stale && whenHeld === 'record' && await heldBy(trading.id)) {
    memo.set(outletId, trading.id)
    return trading.id
  }
  if (stale) await closeLastNight(unit, trading.id, by, whenHeld)
  const id = trading && !stale ? trading.id : newId('bopn')
  unit.add({
    sql: `INSERT INTO bar_openings (id, outlet_id, performance_id, operating_day, state, opened_by, opened_at, created_at, updated_at)
          SELECT ?4, ?2, ${PERFORMANCE}, ?1, 'open', ?5, ?3, ?3, ?3 WHERE NOT EXISTS (SELECT 1 FROM bar_openings WHERE outlet_id = ?2 AND state = 'open')`,
    params: [day, outletId, at, id, by],
  })
  memo.set(outletId, id)
  return id
}

const LAST_NIGHT = { code: 'bar.sale.last-night', reason: 'This sale was started on an earlier show night, so it cannot be paid tonight.', remedy: 'Start a new sale; last night\'s opening voids this one when it closes.' }

/** Ruling 14 for a sale already started (week review ruling 2): one from an earlier show night is not recalled or paid. */
export async function refuseLastNight(operatingDay: string, at: number): Promise<void> {
  if (operatingDay < await operatingDayOf(at)) refuse(LAST_NIGHT.code, LAST_NIGHT.reason, { status: 409, remedy: LAST_NIGHT.remedy })
}

const HELD_TABS = "SELECT holder_name AS name, total_minor AS totalMinor FROM bar_tabs WHERE opening_id = ? AND kind = 'floating' AND state IN ('open', 'settling') ORDER BY opened_at, id"
const CLOSED_TO_SELF = { code: 'bar.opening.stale', reason: 'The bar is closed until last night\'s tabs are settled.', remedy: 'Ask at the bar, or try again later.' }

/** Whether a floating tab or a payment in hand keeps an opening from closing. */
async function heldBy(openingId: string): Promise<boolean> {
  return !!(await first(HELD_TABS, openingId)) || !!(await first(WAITING_SALE, openingId))
}

/** Closes an opening from an earlier show night, unless floating tabs hold it: then names them. */
async function closeLastNight(unit: UnitView, openingId: string, by: string | null, whenHeld: WhenHeld): Promise<void> {
  const held = await all<{ name: string, totalMinor: number }>(HELD_TABS, openingId)
  if (held.length && whenHeld === 'self') refuse(CLOSED_TO_SELF.code, CLOSED_TO_SELF.reason, { status: 409, remedy: CLOSED_TO_SELF.remedy })
  if (held.length) {
    const named = (await Promise.all(held.map(async t => `${t.name} ${await moneyInWords(t.totalMinor)}`))).join(', ')
    refuse('bar.opening.stale', `Settle or write off last night's tabs first: ${named}.`, { status: 409, remedy: 'Settle or write off each tab on the Tabs sheet, then sell again.' })
  }
  if (await first(WAITING_SALE, openingId)) refuse(WAITING.code, WAITING.reason, { status: 409, remedy: WAITING.remedy })
  // Read clear just now, so a statement that changes nothing means another till closed it first.
  await closeOpening(unit, openingId, by, RACED)
}

export interface OpeningRow { id: string, outletId: string, outlet: string, operatingDay: string, state: 'open' | 'closed', openedAt: number, closedAt: number | null, paidMinor: number, sales: number, waiting: number, unpaid: number, required: number }

/** Openings, newest first: those still trading, then the latest closed ones; of one outlet when it is named. */
export async function listOpenings(limit = 50, outletId?: string): Promise<OpeningRow[]> { // not-policy: a screen's page of openings
  return await all<OpeningRow>(
    `SELECT o.id, o.outlet_id AS outletId, t.name AS outlet, o.operating_day AS operatingDay, o.state, o.opened_at AS openedAt, o.closed_at AS closedAt, t.sell_requirement IS NOT NULL AS required,
            coalesce((SELECT sum(total_minor) FROM bar_sales WHERE opening_id = o.id AND state = 'paid'), 0) AS paidMinor,
            (SELECT count(*) FROM bar_sales WHERE opening_id = o.id AND state = 'paid') AS sales,
            (SELECT count(*) FROM bar_sales WHERE opening_id = o.id AND state = 'awaiting_payment' AND tab_id IS NULL) AS waiting,
            (SELECT count(*) FROM bar_sales WHERE opening_id = o.id AND state = 'open') AS unpaid
       FROM bar_openings o JOIN bar_outlets t ON t.id = o.outlet_id
      ${outletId === undefined ? '' : 'WHERE o.outlet_id = ?'}
      ORDER BY o.state = 'open' DESC, o.opened_at DESC, o.id LIMIT ?`,
    ...(outletId === undefined ? [] : [outletId]), limit,
  )
}

const WAITING = { code: 'bar.opening.payment-waiting', reason: 'A bar sale here is waiting for its payment, which may still succeed.', remedy: 'Finish or cancel that payment in the till, then close.' }
const TABS_OPEN = { code: 'bar.opening.tabs-open', reason: 'A floating tab here is still open.', remedy: 'Settle or write off every floating tab, then close.' }

const RACED = { code: 'bar.opening.started-elsewhere', reason: 'Another till has just started tonight\'s opening.', remedy: 'Try again.' }

const FLOATING_OPEN = "SELECT 1 FROM bar_tabs WHERE opening_id = ? AND kind = 'floating' AND state IN ('open', 'settling')"
const WAITING_SALE = "SELECT 1 FROM bar_sales WHERE opening_id = ? AND state = 'awaiting_payment' AND tab_id IS NULL"

/** Closes an opening: its open sales are voided, in one batch, unless one is waiting for its payment or a floating tab is open. */
export async function closeOpening(unit: UnitView, openingId: string, by: string | null, refusal = WAITING): Promise<void> {
  const at = nowMs()
  if (await first(FLOATING_OPEN, openingId)) refuse(TABS_OPEN.code, TABS_OPEN.reason, { status: 409, remedy: TABS_OPEN.remedy })
  unit.add({
    sql: `UPDATE bar_openings SET state = 'closed', closed_by = ?, closed_at = ?, updated_at = ?
          WHERE id = ? AND state = 'open' AND NOT EXISTS (SELECT 1 FROM bar_sales WHERE opening_id = ? AND state = 'awaiting_payment' AND tab_id IS NULL)`,
    params: [by, at, at, openingId, openingId],
  }).expect(1, refusal)
  unit.add({ sql: "UPDATE bar_sales SET state = 'void', voided_at = ?, updated_at = ? WHERE opening_id = ? AND state = 'open'", params: [at, at, openingId] })
  unit.audit({ action: 'state', record: ['bar.opening', openingId], detail: { to: 'closed' } })
}

// An opening is stale once it is older than bar.openings.close-after and has had no sale for this long (part 3).
const QUIET_MS = 3_600_000 // not-policy: part 3's fixed quiet hour

export interface StaleOpening { id: string, outlet: string, openedBy: string | null, held: number }

/** Openings left open (BAR-21): `held` when a payment in hand or a floating tab keeps one from closing. */
export async function staleOpenings(): Promise<StaleOpening[]> {
  const now = nowMs()
  const after = await useSetting('bar.openings.close-after') as number
  return await all<StaleOpening>(
    `SELECT o.id, t.name AS outlet, o.opened_by AS openedBy,
            (EXISTS (SELECT 1 FROM bar_sales WHERE opening_id = o.id AND state = 'awaiting_payment' AND tab_id IS NULL)
              OR EXISTS (SELECT 1 FROM bar_tabs WHERE opening_id = o.id AND kind = 'floating' AND state IN ('open', 'settling'))) AS held
       FROM bar_openings o JOIN bar_outlets t ON t.id = o.outlet_id
      WHERE o.state = 'open' AND o.opened_at < ? AND coalesce((SELECT max(updated_at) FROM bar_sales WHERE opening_id = o.id), o.opened_at) < ?
      ORDER BY o.opened_at, o.id`,
    now - after * 1000, now - QUIET_MS, // not-policy: seconds to milliseconds
  )
}

/** Closes a stale opening as the task, and tells the person who started it. */
export async function closeStale(unit: UnitView, opening: StaleOpening): Promise<void> {
  await closeOpening(unit, opening.id, null)
  if (opening.openedBy) await notify(unit, 'bar.opening-closed', { to: opening.openedBy, variables: { outlet: opening.outlet }, dedupeKey: opening.id, subject: ['bar.opening', opening.id] })
}

export function refuseUnknown(): never {
  return refuse('core.not-found', 'There is no such opening.', { status: 404 })
}
