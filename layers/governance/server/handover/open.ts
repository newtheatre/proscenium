// H1 and the end of H5 (task governance.open-handovers): a pack opens once per post and committee
// year, `handover.opens-before` the outgoing term's last day (or the year end, for a vacant post), with
// the post's checklist copied in. A pack still open when the grace period ends is made ready.
import { all, first, newId, nowMs, refuse, today, useSetting } from '#kit'
import type { UnitView } from '#kit'
import { notify } from '#modules/core'
import { handoverItems } from '../db/schema'
import { addDays, defaultEnd } from '../term-dates'
import { LAST_DAY } from '../terms'
import { graceDays, PACK } from './packs'
import type { PackRow } from './packs'

const DAY = 86_400 // not-policy: seconds in a day
const PAGE = 100 // not-policy: a bound on one run; the next run carries on

export interface DuePack { postId: string, postName: string, yearFrom: string, termId: string | null, outgoingId: string | null }

async function window(): Promise<{ on: string, until: string }> {
  const on = await today()
  return { on, until: addDays(on, Math.round(await useSetting('governance.handover.opens-before') as number / DAY)) }
}

/** Held posts whose earliest-ending term in office ends inside the window, with no pack for the year after. */
async function heldDue(on: string, until: string, postId: string | null): Promise<DuePack[]> {
  const rows = await all<{ postId: string, postName: string, termId: string, outgoingId: string, last: string }>(
    `SELECT p.id AS postId, p.name AS postName, t.id AS termId, t.account_id AS outgoingId, ${LAST_DAY} AS last
      FROM governance_terms t LEFT JOIN governance_term_ends e ON e.term_id = t.id JOIN governance_posts p ON p.id = t.post_id
      WHERE p.archived_at IS NULL AND (?4 IS NULL OR p.id = ?4) AND t.starts_on <= ?1 AND ${LAST_DAY} >= ?1 AND ${LAST_DAY} <= ?2
        AND NOT EXISTS (SELECT 1 FROM governance_handover_packs h WHERE h.post_id = p.id AND h.year_from = date(${LAST_DAY}, '+1 day'))
      ORDER BY p.id, last, t.id LIMIT ?3`, on, until, PAGE, postId)
  const first = new Map<string, DuePack>()
  for (const r of rows) if (!first.has(r.postId)) first.set(r.postId, { postId: r.postId, postName: r.postName, termId: r.termId, outgoingId: r.outgoingId, yearFrom: addDays(r.last, 1) })
  return [...first.values()]
}

/** Vacant posts, when the committee year ends inside the window: a pack with no outgoing holder. */
async function vacantDue(on: string, until: string, postId: string | null): Promise<DuePack[]> {
  const yearEnd = await useSetting('core.organisation.year-end') as string | null
  const end = yearEnd ? defaultEnd({ termRule: 'year_end', termDays: null }, on, yearEnd) : null
  if (!end || end > until) return []
  const yearFrom = addDays(end, 1)
  const rows = await all<{ postId: string, postName: string }>(`SELECT p.id AS postId, p.name AS postName FROM governance_posts p WHERE p.archived_at IS NULL AND (?4 IS NULL OR p.id = ?4)
      AND NOT EXISTS (SELECT 1 FROM governance_terms t LEFT JOIN governance_term_ends e ON e.term_id = t.id
        WHERE t.post_id = p.id AND t.starts_on <= ?1 AND coalesce(${LAST_DAY}, '9999-12-31') >= ?1)
      AND NOT EXISTS (SELECT 1 FROM governance_handover_packs h WHERE h.post_id = p.id AND h.year_from = ?2)
    ORDER BY p.id LIMIT ?3`, on, yearFrom, PAGE, postId)
  return rows.map(r => ({ ...r, yearFrom, termId: null, outgoingId: null }))
}

export async function duePacks(): Promise<DuePack[]> {
  const { on, until } = await window()
  return [...await heldDue(on, until, null), ...await vacantDue(on, until, null)]
}

/** "Open handover" on a post: its next pack now, whatever the window, or the one already open. */
export async function openNow(unit: UnitView, postId: string): Promise<string> {
  const on = await today()
  const [due] = [...await heldDue(on, '9999-12-31', postId), ...await vacantDue(on, '9999-12-31', postId)]
  if (due) return openPack(unit, due)
  const open = await first<{ id: string }>('SELECT id FROM governance_handover_packs WHERE post_id = ? AND state != \'received\' ORDER BY year_from DESC LIMIT 1', postId)
  return open?.id ?? refuse('governance.handover.nothing-to-open', 'Nobody\'s term of this post has an end date, so there is nothing to hand over yet.', { status: 409, remedy: 'Record when the current term ends first.' })
}

/** H1: the pack, guarded by the (post, year) key on the statement, its checklist, and the outgoing holder told. */
export async function openPack(unit: UnitView, due: DuePack): Promise<string> {
  const id = newId('gvh')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO governance_handover_packs (id, post_id, year_from, term_id, outgoing_account_id, state, created_at, updated_at)
      SELECT ?1, ?2, ?3, ?4, ?5, 'open', ?6, ?6 WHERE NOT EXISTS (SELECT 1 FROM governance_handover_packs WHERE post_id = ?2 AND year_from = ?3)`,
    params: [id, due.postId, due.yearFrom, due.termId, due.outgoingId, at],
  }).expect(1, { code: 'governance.handover.already-open', reason: 'This post\'s pack for that year was opened a moment ago.' })
  const items = await all<{ text: string, sort: number }>('SELECT text, sort_order AS sort FROM governance_post_checklist_items WHERE post_id = ? AND archived_at IS NULL ORDER BY sort_order, id', due.postId)
  if (items.length) unit.insertSet(handoverItems, items.map(i => ({ id: newId('gvi'), packId: id, text: i.text, sort: i.sort })))
  unit.audit({ action: 'create', record: ['governance.handover-pack', id], detail: { postId: due.postId, yearFrom: due.yearFrom } })
  if (due.outgoingId)
    await notify(unit, 'governance.handover-opened', { to: due.outgoingId, variables: { post: due.postName, pack: id }, dedupeKey: `handover-opened:${id}`, subject: ['governance.handover-pack', id] })
  return id
}

/** End of H5: open packs whose outgoing holder's grace has ended. */
export async function packsPastGrace(): Promise<PackRow[]> {
  const on = await today()
  const grace = await graceDays()
  const rows = await all<PackRow>(`${PACK} WHERE h.state = 'open' ORDER BY h.year_from, h.id LIMIT ?`, PAGE)
  return rows.filter(r => addDays(r.lastDay, grace) < on)
}
