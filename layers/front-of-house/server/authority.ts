// The three facts (part 3, "The three facts"; FH-02, FH-03). Each is a pure read of stored times,
// through the account scope, so a merged person is on shift once and every screen gets one answer.
// Nothing is cached beyond the request: losing a fact takes effect on the next request.
import { all, first, nowMs, usePoint } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { AUTHORITY_STATES, LIVE_STATES } from './db/schema'
import type { WorkedAt, WorkScope } from './points/worked-at'

const quoted = (states: readonly string[]) => states.map(s => `'${s}'`).join(', ')
const AUTHORITY = quoted(AUTHORITY_STATES)
const LIVE = quoted(LIVE_STATES)

export interface Holding { holds: boolean, until?: number, performanceId?: string, assignmentId?: string }

// The shifts that give authority now, in a scope: ?2 performances as JSON, ?4 a venue, either null for any.
// A performance's own shift holds on it; a venue shift (no performance) holds on each performance in its
// venue, and space if it names one, that overlaps its window (WSAF finding 16). Columns: h.assignment_id,
// h.account_id, h.performance_id, h.window_closes_at.
const AUTHORISING = (lead?: boolean) => `FROM (
        SELECT a.id AS assignment_id, a.account_id, s.performance_id, s.window_closes_at, s.duty_id
          FROM front_of_house_assignments a JOIN front_of_house_shifts s ON s.id = a.shift_id
         WHERE a.state IN (${AUTHORITY}) AND s.state = 'published' AND s.performance_id IS NOT NULL
           AND ?3 BETWEEN s.window_opens_at AND s.window_closes_at
        UNION ALL
        SELECT a.id, a.account_id, p.id, s.window_closes_at, s.duty_id
          FROM front_of_house_assignments a JOIN front_of_house_shifts s ON s.id = a.shift_id
          JOIN core_performances p ON p.venue_id = s.venue_id AND (s.space_id IS NULL OR p.space_id = s.space_id)
           AND p.state NOT IN ('draft', 'cancelled') AND p.starts_at <= s.window_closes_at AND p.ends_at >= s.window_opens_at
         WHERE a.state IN (${AUTHORITY}) AND s.state = 'published' AND s.performance_id IS NULL AND s.venue_id IS NOT NULL
           AND ?3 BETWEEN s.window_opens_at AND s.window_closes_at
      ) h
       ${lead ? 'JOIN front_of_house_duties d ON d.id = h.duty_id AND d.is_lead = 1' : ''}
      WHERE (?2 IS NULL OR h.performance_id IN (SELECT value FROM json_each(?2)))
        AND (?4 IS NULL OR h.performance_id IN (SELECT id FROM core_performances WHERE venue_id = ?4))` // not-policy: numbered parameters

const scopeParams = (scope?: WorkScope) => [scope && 'performances' in scope ? JSON.stringify(scope.performances) : null, nowMs(), scope && 'venueId' in scope ? scope.venueId : null]

/**
 * Whether the account is on shift now: a confirmed (or release-requested, or checked-in) assignment
 * on a published shift of a performance in the scope, or a venue shift overlapping it, with now inside the window. With no scope, on
 * shift for any. `lead` narrows it to a lead duty. `until` is just after the window closes.
 */
export async function onShift(accountId: string, scope?: WorkScope, options: { lead?: boolean } = {}): Promise<Holding> {
  const row = await first<{ id: string, performance_id: string, window_closes_at: number }>(
    `SELECT h.assignment_id AS id, h.performance_id, h.window_closes_at ${AUTHORISING(options.lead)}
        AND h.account_id IN (${accountScopeSql('?1')})
      ORDER BY h.window_closes_at DESC LIMIT 1`,
    accountId, ...scopeParams(scope))
  // The window is inclusive and the kit's `until` is the first moment the fact no longer holds.
  return row ? { holds: true, until: row.window_closes_at + 1, performanceId: row.performance_id, assignmentId: row.id } : { holds: false }
}

/** The accounts on shift now, in the scope or for any performance. */
export async function onShiftHolders(scope?: WorkScope, options: { lead?: boolean } = {}): Promise<string[]> {
  const rows = await all<{ account_id: string }>(
    `SELECT DISTINCT h.account_id AS account_id ${AUTHORISING(options.lead)} ORDER BY h.account_id`,
    null, ...scopeParams(scope)) // ?1, the account, is not asked about here
  return rows.map(r => r.account_id)
}

/** The performances the account is on shift for now, which a search the fact allowed keeps to. */
export async function onShiftPerformances(accountId: string, options: { lead?: boolean } = {}): Promise<string[]> {
  const rows = await all<{ performance_id: string }>(
    `SELECT DISTINCT h.performance_id AS performance_id ${AUTHORISING(options.lead)}
        AND h.account_id IN (${accountScopeSql('?1')}) ORDER BY h.performance_id`,
    accountId, ...scopeParams())
  return rows.map(r => r.performance_id)
}

/**
 * Whether the account has a live assignment (requested included) on any shift whose window has not
 * closed, a shift not tied to a performance included. Opens the members' area, and nothing else.
 */
export async function rostered(accountId: string): Promise<Holding> {
  const row = await first<{ until: number }>(
    `SELECT max(s.window_closes_at) AS until FROM front_of_house_assignments a
       JOIN front_of_house_shifts s ON s.id = a.shift_id
      WHERE a.account_id IN (${accountScopeSql('?1')}) AND a.state IN (${LIVE})
        AND s.state IN ('draft', 'published') AND s.window_closes_at >= ?2`,
    accountId, nowMs())
  return row?.until ? { holds: true, until: row.until + 1 } : { holds: false }
}

export async function rosteredHolders(): Promise<string[]> {
  const rows = await all<{ account_id: string }>(
    `SELECT DISTINCT a.account_id FROM front_of_house_assignments a JOIN front_of_house_shifts s ON s.id = a.shift_id
      WHERE a.state IN (${LIVE}) AND s.state IN ('draft', 'published') AND s.window_closes_at >= ? ORDER BY a.account_id`,
    nowMs())
  return rows.map(r => r.account_id)
}

/**
 * Where a record is worked, for a fact asked on it: undefined with no record (any performance), null
 * when it is not worked at one. Shifts and assignments are this module's; other types are contributed.
 */
export async function workScope(record?: { type: string, id: string }): Promise<WorkScope | null | undefined> {
  if (!record) return undefined
  if (record.type === 'core.performance') return { performances: [record.id] }
  const own = OWN_PERFORMANCE[record.type]
  if (own) {
    const found = (await first<{ performance_id: string | null }>(own, record.id))?.performance_id
    return found ? { performances: [found] } : null
  }
  const contributed = (await usePoint<WorkedAt>('front-of-house.worked-at')).find(c => c.value.type === record.type)
  return contributed ? await contributed.value.where(record.id) : null
}

const OWN_PERFORMANCE: Record<string, string> = {
  'front-of-house.shift': 'SELECT performance_id FROM front_of_house_shifts WHERE id = ?',
  'front-of-house.assignment': 'SELECT s.performance_id FROM front_of_house_assignments a JOIN front_of_house_shifts s ON s.id = a.shift_id WHERE a.id = ?',
}
