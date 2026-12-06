// Screen 12, PP-22: the entries a person applied for or is a contact on, each state in plain words and, once they have
// been told, its slots. Nothing a reviewer or a programmer wrote is read here.
import { all, usePoint } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { callRef } from './call'
import { inUse } from './people'
import { STANDING } from './standing'
import type { MyEntry } from '../shared/mine'
import type { EntryLink, EntryLinks } from './points/entry-links'

/** Entries the person (?1, with any account merged into it) applied for or is a contact on. */
const MINE = `SELECT id FROM programme_planning_entries WHERE applicant_account_id IN (${accountScopeSql('?1')})
  UNION SELECT ep.entry_id FROM programme_planning_entry_people ep WHERE ep.role = 'contact' AND ep.account_id IN (${accountScopeSql('?1')}) AND ${inUse('ep')}`

export async function myEntries(accountId: string): Promise<MyEntry[]> {
  const rows = await all<Omit<MyEntry, 'slots' | 'responseId'> & { sourceRef: string | null, applied: number }>(`SELECT e.id, coalesce(p.title, e.title) AS title, e.state, s.name AS season,
      e.source_ref AS sourceRef, e.applicant_account_id IN (${accountScopeSql('?1')}) AS applied
    FROM programme_planning_entries e JOIN programme_planning_plans pp ON pp.id = e.plan_id JOIN core_seasons s ON s.id = pp.season_id
    LEFT JOIN core_productions p ON p.id = e.production_id
    WHERE e.id IN (${MINE}) ORDER BY e.created_at DESC, e.id`, accountId)
  if (!rows.length) return []
  // Only what the act was told: a placement once its message went (told_fingerprint) and still on.
  const slots = await all<{ entryId: string, startsAt: number, endsAt: number, space: string, venue: string }>(`SELECT pl.entry_id AS entryId, cp.starts_at AS startsAt, cp.ends_at AS endsAt, sp.name AS space, v.name AS venue
    FROM programme_planning_placements pl JOIN core_performances cp ON cp.id = pl.performance_id
    JOIN core_spaces sp ON sp.id = cp.space_id JOIN core_venues v ON v.id = sp.venue_id
    WHERE pl.told_fingerprint IS NOT NULL AND cp.state = 'scheduled' AND ${STANDING}
      AND pl.entry_id IN (${MINE})
    ORDER BY cp.starts_at`, accountId)
  const links = await linksFor(rows.filter(r => r.state === 'accepted').map(r => r.id), accountId)
  // Only the applicant has the proposal under My forms; a contact named on it does not.
  const prefix = callRef('')
  return rows.map(({ sourceRef, applied, ...r }) => ({
    ...r,
    responseId: applied && sourceRef?.startsWith(prefix) ? sourceRef.slice(prefix.length) : null,
    slots: slots.filter(s => s.entryId === r.id).map(({ entryId: _, ...s }) => s),
    links: links.filter(l => l.entryId === r.id).map(({ entryId: _, ...l }) => l),
  }))
}

/** PP-43: every contributor's links for the accepted entries; one that fails gives none rather than failing the page. */
async function linksFor(entryIds: string[], accountId: string): Promise<EntryLink[]> {
  if (!entryIds.length) return []
  const found = await Promise.all((await usePoint<EntryLinks>('programme-planning.entry-links')).map(c => c.value.linksFor(entryIds, accountId).catch(() => [])))
  return found.flat()
}

export async function myEntryCount(accountId: string): Promise<number> {
  return (await all<{ n: number }>(`SELECT count(*) AS n FROM (${MINE})`, accountId))[0]?.n ?? 0
}
