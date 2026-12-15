// The Bar tabs screen (S17; BAR-26): every tab with its filters and the "Owed" view, one tab with its
// sales and payment, writing one off with a reason and raising a floating tab's limit. Neither is
// done by the person who opened the tab or whose tab it is.
import { z } from 'zod'
import { all, can, first, nowMs, refuse, requireAbility, retentionSeconds, theatreTimeZone, useSetting, type Actor, type UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { instantOfLocal, previousDate } from '#kit/clock'
import { accountLabels } from '#modules/core'
import { guardShownTotal, refuseOtherTotal, TAB_NOT_OPEN } from './tabs'
import { tabs as tabsTable } from './db/schema'

const id = z.string().min(1).max(64) // not-policy: an id's length
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/) // not-policy: an ISO date's shape

export const tabFilters = z.object({
  kind: z.enum(['staff', 'floating']).optional(),
  state: z.enum(['open', 'settling', 'settled', 'written_off', 'joined']).optional(),
  outlet: id.optional(),
  from: day.optional(),
  to: day.optional(),
  name: z.string().trim().min(1).max(80).optional(), // not-policy: a name's length
  // "Owed": open staff tabs, oldest first.
  owed: z.enum(['yes']).optional(),
}).strict()

export interface TabListRow { id: string, name: string | null, kind: 'staff' | 'floating', outlet: string | null, openedAt: number, sales: number, totalMinor: number, limitMinor: number | null, state: string, closedEmpty: boolean }

// A floating tab closed owing nothing is stored as settled with no payment (ruling 16); it is shown as closed with
// nothing owed until the bar's next migration gives it a state of its own (week review ruling 4).
const CLOSED_EMPTY = "(t.state = 'settled' AND t.part_id IS NULL AND t.total_minor = 0) AS closedEmpty"

const PAGE = 200 // not-policy: one screen of tabs

/** The show days a date filter names, as instants: from the start of `from` to the start of the day after `to`. */
async function bounds(filters: { from?: string, to?: string }): Promise<[number | null, number | null]> {
  if (!filters.from && !filters.to) return [null, null]
  const zone = await theatreTimeZone()
  const start = await useSetting('core.locale.day-start') as string
  return [filters.from ? instantOfLocal(filters.from, start, zone) : null, filters.to ? instantOfLocal(previousDate(filters.to, -1), start, zone) : null]
}

/** Bar tabs, newest first, or the open staff tabs oldest first. The name filter narrows, never searches. */
export async function listTabs(filters: z.infer<typeof tabFilters>): Promise<TabListRow[]> {
  const owed = filters.owed === 'yes'
  const name = filters.name ? `%${filters.name.toLowerCase()}%` : null
  const [from, to] = await bounds(filters)
  const rows = await all<Omit<TabListRow, 'closedEmpty'> & { closedEmpty: number }>(
    `SELECT t.id, t.holder_name AS name, t.kind, o.name AS outlet, t.opened_at AS openedAt, t.total_minor AS totalMinor, t.limit_minor AS limitMinor, t.state, ${CLOSED_EMPTY},
            (SELECT count(*) FROM bar_sales s WHERE s.tab_id = t.id AND s.state <> 'void') AS sales
       FROM bar_tabs t LEFT JOIN bar_outlets o ON o.id = t.outlet_id
      WHERE (?1 = 0 OR (t.kind = 'staff' AND t.state = 'open')) AND (?2 IS NULL OR t.kind = ?2) AND (?3 IS NULL OR t.state = ?3) AND (?4 IS NULL OR t.outlet_id = ?4)
        AND (?5 IS NULL OR t.opened_at >= ?5) AND (?6 IS NULL OR t.opened_at < ?6) AND (?7 IS NULL OR lower(t.holder_name) LIKE ?7)
      ORDER BY CASE WHEN ?1 = 1 THEN t.opened_at ELSE -t.opened_at END, t.id LIMIT ?8`, // not-policy: numbered parameters
    owed ? 1 : 0, filters.kind ?? null, filters.state ?? null, filters.outlet ?? null, from, to, name, PAGE,
  )
  return rows.map(r => ({ ...r, closedEmpty: !!r.closedEmpty }))
}

interface TabFull { id: string, kind: 'staff' | 'floating', name: string | null, state: string, outletId: string | null, outlet: string | null, totalMinor: number, limitMinor: number | null, currency: string, openedBy: string | null, holder: string | null, openedAt: number, closedAt: number | null, partId: string | null, reason: string | null, closedEmpty: number }

const tabOf = (tabId: string) => first<TabFull>(
  `SELECT t.id, t.kind, t.holder_name AS name, t.state, t.outlet_id AS outletId, o.name AS outlet, t.total_minor AS totalMinor, t.limit_minor AS limitMinor, t.currency,
          t.opened_by AS openedBy, t.holder_account AS holder, t.opened_at AS openedAt, t.closed_at AS closedAt, t.part_id AS partId, r.label AS reason, ${CLOSED_EMPTY}
     FROM bar_tabs t LEFT JOIN bar_outlets o ON o.id = t.outlet_id LEFT JOIN core_terms r ON r.id = t.write_off_reason_term WHERE t.id = ?`,
  tabId,
)

/** Why this person may not write the tab off or raise its limit, or null when they may. */
async function barredFrom(actor: Actor, tab: TabFull): Promise<'opened' | 'own' | 'ability' | null> {
  if (actor.accountId && tab.openedBy === actor.accountId) return 'opened'
  const answer = await can(actor, 'bar.tab.write-off', ['bar.tab', tab.id])
  if (answer.allowed) return null
  return actor.accountId && tab.holder === actor.accountId ? 'own' : 'ability'
}

/** One tab for its page: what it owes, its sales, its payment, and whether this person may write it off. */
export async function tabRecord(actor: Actor, tabId: string) {
  const tab = await tabOf(tabId)
  if (!tab) refuse('core.not-found', 'There is no such bar tab.', { status: 404 })
  const sales = await all<{ reference: string, at: number, totalMinor: number, state: string, selfServed: number, items: number }>(
    `SELECT s.reference, s.created_at AS at, s.total_minor AS totalMinor, s.state, s.self_served AS selfServed,
            coalesce((SELECT sum(quantity) FROM bar_sale_lines WHERE sale_id = s.id), 0) AS items
       FROM bar_sales s WHERE s.tab_id = ? OR s.tab_id IN (SELECT id FROM bar_tabs WHERE joined_to = ?) ORDER BY s.created_at DESC, s.id DESC`,
    tabId, tabId,
  )
  const names = await accountLabels([tab!.openedBy].filter((x): x is string => !!x))
  const barred = tab!.state === 'open' ? await barredFrom(actor, tab!) : null
  // A joined tab is paid or written off only with the tab it joined, so its page says what became of that one.
  const joinedTo = tab!.state === 'joined'
    ? await first<{ id: string, name: string | null, state: string, closedAt: number | null }>('SELECT k.id, k.holder_name AS name, k.state, k.closed_at AS closedAt FROM bar_tabs t JOIN bar_tabs k ON k.id = t.joined_to WHERE t.id = ?', tabId)
    : null
  const { holder: _holder, ...shown } = tab!
  return { tab: { ...shown, closedEmpty: !!tab!.closedEmpty, openedBy: tab!.openedBy ? names[tab!.openedBy] ?? null : null, joinedTo }, sales, barred, mayChange: tab!.state === 'open' && barred === null }
}

export const writeOffInput = z.object({ reasonTermId: id, expectedTotalMinor: z.number().int().min(0) }).strict()
export const limitInput = z.object({ limitMinor: z.number().int().min(1).max(10_000_000) }).strict() // not-policy: a sanity ceiling

const REASON_UNKNOWN = { code: 'bar.tab.reason-unknown', reason: 'That reason is not on the list.', remedy: 'Choose a reason from the list.' }
const BARRED = {
  opened: { code: 'bar.tab.opened-it', reason: 'You opened this tab, so someone else must write it off or change its limit.' },
  own: { code: 'bar.tab.own', reason: 'This is your own tab, so someone else must write it off or change its limit.' },
}

// The guard on the statement: whoever acts did not open the tab, under any account merged into theirs.
const notOpener = (n: number) => `(opened_by IS NULL OR opened_by NOT IN (${accountScopeSql(`?${n}`)}))`

async function changeable(actor: Actor, tabId: string): Promise<TabFull> {
  const tab = await tabOf(tabId)
  if (!tab) refuse('core.not-found', 'There is no such bar tab.', { status: 404 })
  if (actor.accountId && tab!.openedBy === actor.accountId) refuse(BARRED.opened.code, BARRED.opened.reason, { status: 403, remedy: 'Ask a bar manager or a finance officer.' })
  await requireAbility(actor, 'bar.tab.write-off', ['bar.tab', tabId])
  if (tab!.state !== 'open') refuse(TAB_NOT_OPEN.code, TAB_NOT_OPEN.reason, { status: 409, remedy: TAB_NOT_OPEN.remedy })
  return tab!
}

const LISTED_REASON = "id = ? AND vocabulary_key = 'bar.write-off-reason' AND retired_at IS NULL"

/** Writes an open tab off with a reason: its sales stay on it, unpaid, and nothing is posted. */
export async function writeOff(unit: UnitView, actor: Actor, tabId: string, input: z.infer<typeof writeOffInput>): Promise<void> {
  const tab = await changeable(actor, tabId)
  if (!await first(`SELECT 1 FROM core_terms WHERE ${LISTED_REASON}`, input.reasonTermId))
    refuse(REASON_UNKNOWN.code, REASON_UNKNOWN.reason, { status: 422, remedy: REASON_UNKNOWN.remedy, fields: { reasonTermId: 'unknown' } })
  await refuseOtherTotal({ total_minor: tab.totalMinor, currency: tab.currency }, input.expectedTotalMinor, 'Look at the tab again and write it off.')
  const at = nowMs()
  await guardShownTotal(unit, tab, input.expectedTotalMinor, at)
  const guard = notOpener(6) // not-policy: a parameter number
  unit.add({
    sql: `UPDATE bar_tabs SET state = 'written_off', write_off_reason_term = ?1, closed_by = ?2, closed_at = ?3, updated_at = ?3
          WHERE id = ?4 AND state = 'open' AND total_minor = ?5 AND ${guard}
            AND EXISTS (SELECT 1 FROM core_terms WHERE ${LISTED_REASON.replace('?', '?1')})`, // not-policy: numbered parameters
    params: [input.reasonTermId, actor.accountId ?? null, at, tabId, input.expectedTotalMinor, actor.accountId ?? ''],
  }).expect(1, { code: 'bar.tab.write-off-changed', reason: 'That reason has just been retired, or you opened this tab under another account.', remedy: 'Choose another reason, or ask someone else to write it off.' })
  unit.audit({ action: 'state', record: ['bar.tab', tabId], detail: { to: 'written_off', totalMinor: tab.totalMinor, reasonTermId: input.reasonTermId } })
}

/** Raises a floating tab's limit, never below what it owes. */
export async function raiseLimit(unit: UnitView, actor: Actor, tabId: string, input: z.infer<typeof limitInput>): Promise<void> {
  const tab = await changeable(actor, tabId)
  if (tab.kind !== 'floating') refuse('bar.tab.staff-limit', 'A staff tab\'s limit is the bar\'s setting.', { status: 409, remedy: 'Change the staff tab limit in the bar\'s settings.' })
  if (tab.limitMinor !== null && input.limitMinor <= tab.limitMinor) refuse('bar.tab.limit-lower', 'A limit can only be raised.', { status: 422, remedy: 'Enter more than the current limit.' })
  unit.add({
    sql: `UPDATE bar_tabs SET limit_minor = ?1, updated_at = ?2 WHERE id = ?3 AND state = 'open' AND kind = 'floating' AND limit_minor IS NOT NULL AND limit_minor < ?1 AND ${notOpener(4)}`, // not-policy: numbered parameters
    params: [input.limitMinor, nowMs(), tabId, actor.accountId ?? ''],
  }).expect(1, { code: 'bar.tab.limit-changed', reason: 'The tab changed while you were looking at it.', remedy: 'Refresh the tab.' })
  unit.audit({ action: 'update', record: ['bar.tab', tabId], detail: { fromMinor: tab.limitMinor, limitMinor: input.limitMinor } })
}

/** The retention sweep: names and addresses on tabs closed longer ago than bar.retention.tab-names. */
export async function sweepTabNames(unit: UnitView): Promise<void> {
  const kept = await retentionSeconds(tabsTable)
  if (kept === null) return
  unit.add({
    sql: `UPDATE bar_tabs SET holder_name = NULL, holder_email = NULL, holder_email_digest = NULL, updated_at = ?
          WHERE state IN ('settled', 'written_off', 'joined') AND coalesce(closed_at, updated_at) < ?
            AND (holder_name IS NOT NULL OR holder_email IS NOT NULL OR holder_email_digest IS NOT NULL)`,
    params: [nowMs(), nowMs() - kept * 1000], // not-policy: seconds to milliseconds
  })
}
