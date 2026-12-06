// Screen 6 (PP-02, W4, W6, W8): one entry's details, its entry windows and tech needs, and where it
// is placed or pencilled. Editing raises the plan's version, since the board reads all of it.
import { z } from 'zod'
import { all, can, first, nowMs, refuse } from '#kit'
import type { Actor, UnitView } from '#kit'
import { listCollections, listTerms } from '#modules/core'
import { ENTRY_KINDS, ENTRY_LIMITS, ENTRY_SHAPES, NEED_LEVELS, RIGHTS, TECH_NEED, WINDOW_KINDS } from '../shared/plans'
import type { EntryDetail } from '../shared/entry'
import { entryWindows } from './db/schema'
import { onEntry, peopleOf } from './people'
import { raiseVersion, requirePlan } from './plans'
import { STANDING } from './standing'
import { stageColumns } from './call-stage'

export const entryPatch = z.object({
  title: z.string().trim().min(1).max(ENTRY_LIMITS.title).optional(),
  kind: z.enum(ENTRY_KINDS).optional(),
  shape: z.enum(ENTRY_SHAPES).optional(),
  minutes: z.number().int().min(1).max(ENTRY_LIMITS.minutes).nullable().optional(),
  getInMinutes: z.number().int().min(0).max(ENTRY_LIMITS.getInOut).optional(),
  getOutMinutes: z.number().int().min(0).max(ENTRY_LIMITS.getInOut).optional(),
  performancesWanted: z.number().int().min(1).max(ENTRY_LIMITS.wanted).optional(),
  rightsStatus: z.enum(RIGHTS).optional(),
  staffNote: z.string().trim().max(ENTRY_LIMITS.note).nullable().optional(),
})
const ENTRY_WINDOWS = 40 // not-policy: a bound on one entry's list
export const windowsInput = z.object({
  windows: z.array(z.object({ kind: z.enum(WINDOW_KINDS), startsAt: z.number().int(), endsAt: z.number().int() }).refine(w => w.endsAt > w.startsAt, { message: 'programme-planning.entry.window-order', path: ['endsAt'] })).max(ENTRY_WINDOWS),
})
export const needsInput = z.object({ needs: z.array(z.object({ termId: z.string(), level: z.enum(NEED_LEVELS) })).max(60) }) // not-policy: a bound on one request
export const collectionsInput = z.object({ collectionIds: z.array(z.string()).max(40) }) // not-policy: a bound on one request

const COLUMNS: Record<keyof z.infer<typeof entryPatch>, string> = {
  title: 'title', kind: 'kind', shape: 'shape', minutes: 'minutes', getInMinutes: 'get_in_minutes', getOutMinutes: 'get_out_minutes',
  performancesWanted: 'performances_wanted', rightsStatus: 'rights_status', staffNote: 'staff_note',
}

interface Found { id: string, planId: string, state: string, productionId: string | null }

/** The entry, or a 404. */
export async function findEntry(id: string | undefined): Promise<Found> {
  const row = id ? await first<Found>('SELECT id, plan_id AS planId, state, production_id AS productionId FROM programme_planning_entries WHERE id = ?', id) : null
  if (!row) refuse('core.not-found', 'There is no such entry.', { status: 404 })
  return row!
}

/** Everything screen 6 shows about an entry, and whether the reader may change it. */
export async function entryDetail(actor: Actor, id: string | undefined): Promise<EntryDetail> {
  const found = await findEntry(id)
  const entry = (await first<EntryDetail['entry']>(`SELECT e.id, e.plan_id AS planId, s.slug AS seasonSlug, s.name AS seasonName, coalesce(p.title, e.title) AS title, e.kind, e.shape, e.state, e.source,
      e.production_id AS productionId, coalesce(p.running_minutes, e.minutes) AS minutes, e.get_in_minutes AS getInMinutes, e.get_out_minutes AS getOutMinutes,
      e.performances_wanted AS performancesWanted, e.rights_status AS rightsStatus, e.staff_note AS staffNote, a.name AS applicantName, ${stageColumns('e')}
    FROM programme_planning_entries e JOIN programme_planning_plans pl ON pl.id = e.plan_id JOIN core_seasons s ON s.id = pl.season_id
    LEFT JOIN core_productions p ON p.id = e.production_id LEFT JOIN core_accounts a ON a.id = e.applicant_account_id WHERE e.id = ?`, found.id))!
  const windows = await all<EntryDetail['windows'][number]>('SELECT id, kind, starts_at AS startsAt, ends_at AS endsAt FROM programme_planning_entry_windows WHERE entry_id = ? ORDER BY starts_at, id', found.id)
  const needs = await all<EntryDetail['needs'][number]>(`SELECT n.term_id AS termId, t.label, n.level FROM programme_planning_entry_needs n JOIN core_terms t ON t.id = n.term_id
    WHERE n.entry_id = ? ORDER BY n.level DESC, lower(t.label)`, found.id)
  const choices = await all<EntryDetail['choices'][number]>(`SELECT o.id, o.label, sp.name AS space FROM programme_planning_slot_choices c
    JOIN programme_planning_offered_slots o ON o.id = c.offered_slot_id JOIN core_spaces sp ON sp.id = o.space_id WHERE c.entry_id = ? ORDER BY c.rank`, found.id)
  const placed = await all<EntryDetail['placed'][number]>(`SELECT 'placement' AS kind, cp.id, sp.name AS space, cp.starts_at AS startsAt, cp.ends_at AS endsAt, cp.state FROM programme_planning_placements pl
      JOIN core_performances cp ON cp.id = pl.performance_id JOIN core_spaces sp ON sp.id = cp.space_id WHERE pl.entry_id = ? AND cp.state <> 'cancelled' AND ${STANDING}
    UNION ALL SELECT 'pencil', c.id, sp.name, coalesce(h.starts_at, c.starts_at), coalesce(h.ends_at, c.ends_at), CASE WHEN c.line_up_of IS NULL THEN 'option-' || c.option ELSE 'line-up' END
      FROM programme_planning_pencils c LEFT JOIN core_performances h ON h.id = c.line_up_of JOIN core_spaces sp ON sp.id = coalesce(h.space_id, c.space_id) WHERE c.entry_id = ?
    ORDER BY startsAt`, found.id, found.id)
  const manage = (await can(actor, 'programme-planning.entry.manage', ['programme-planning.entry', found.id])).allowed
  const options = manage ? (await listTerms(TECH_NEED)).map(t => ({ id: t.id, label: t.label })) : []
  const plan = await requirePlan(found.planId)
  const ownCollections = manage && !found.productionId ? await collectionChoices(plan.seasonId) : []
  return {
    entry, windows, needs, choices, people: await peopleOf(found.id), placed, collections: await collectionsOf(found),
    plan: { version: plan.version, state: plan.state },
    may: { manage: manage && (found.state === 'candidate' || found.state === 'accepted'), decide: plan.state !== 'closed' && await mayDecide(actor, found.id) },
    needOptions: options, collectionOptions: ownCollections.map(c => ({ id: c.value, label: c.label })),
  }
}

/** PP-07: who may accept, decline or withdraw it from its page; never somebody on it. */
async function mayDecide(actor: Actor, entryId: string): Promise<boolean> {
  if (!(await can(actor, 'programme-planning.entry.decide', ['programme-planning.entry', entryId])).allowed) return false
  return !actor.accountId || !(await onEntry(entryId, actor.accountId))
}

/** The collections an entry of a plan for this season could be in: the season's and those of no season, not archived. */
export async function collectionChoices(seasonId: string): Promise<{ value: string, label: string }[]> {
  return (await listCollections()).filter(c => c.state !== 'archived' && (!c.seasonId || c.seasonId === seasonId)).map(c => ({ value: c.id, label: c.name }))
}

/** Its own collections, and its production's once it has one. */
function collectionsOf(found: Found): Promise<EntryDetail['collections']> {
  return all<EntryDetail['collections'][number]>(`SELECT c.id, c.name AS label FROM core_collections c
    WHERE c.id IN (SELECT value FROM json_each((SELECT collection_ids FROM programme_planning_entries WHERE id = ?)))
      OR c.id IN (SELECT collection_id FROM core_collection_productions WHERE production_id = ?)
    ORDER BY c.sort, lower(c.name)`, found.id, found.productionId)
}

function open(found: Found): void {
  if (found.state !== 'candidate' && found.state !== 'accepted') refuse('programme-planning.entry.closed', 'This entry has been declined or withdrawn.', { status: 409 })
}

const touchPlan = (unit: UnitView, planId: string) => raiseVersion(unit, planId)

/** The fields given, changed; an accepted entry's title and running time are its production's. */
export async function updateEntry(unit: UnitView, id: string | undefined, input: z.infer<typeof entryPatch>): Promise<void> {
  const found = await findEntry(id)
  open(found)
  if (found.productionId && (input.title !== undefined || input.minutes !== undefined))
    refuse('programme-planning.entry.production-owns', 'The title and running time are now the production\'s.', { status: 409, remedy: 'Change them on the production.' })
  const given = (Object.keys(COLUMNS) as (keyof typeof COLUMNS)[]).filter(k => input[k] !== undefined)
  if (!given.length) return
  touchPlan(unit, found.planId)
  unit.add({
    sql: `UPDATE programme_planning_entries SET ${given.map(k => `${COLUMNS[k]} = ?`).join(', ')}, updated_at = ? WHERE id = ? AND state IN ('candidate', 'accepted')`,
    params: [...given.map(k => k === 'staffNote' ? input.staffNote || null : input[k]), nowMs(), found.id],
  }).expect(1)
  unit.audit({ action: 'update', record: ['programme-planning.entry', found.id], detail: { fields: given.length } })
}

/** W6: the entry's windows, replaced as a set. */
export async function setWindows(unit: UnitView, id: string | undefined, input: z.infer<typeof windowsInput>): Promise<void> {
  const found = await findEntry(id)
  open(found)
  touchPlan(unit, found.planId)
  unit.add({ sql: 'DELETE FROM programme_planning_entry_windows WHERE entry_id = ?', params: [found.id] })
  if (input.windows.length) unit.insertSet(entryWindows, input.windows.map(w => ({ entryId: found.id, ...w })))
  unit.audit({ action: 'update', record: ['programme-planning.entry', found.id], detail: { windows: input.windows.length } })
}

/** W8: the entry's tech needs, replaced as a set; each must be a current term of the list. */
export async function setNeeds(unit: UnitView, id: string | undefined, input: z.infer<typeof needsInput>): Promise<void> {
  const found = await findEntry(id)
  open(found)
  const needs = [...new Map(input.needs.map(n => [n.termId, n])).values()]
  touchPlan(unit, found.planId)
  unit.add({ sql: 'DELETE FROM programme_planning_entry_needs WHERE entry_id = ?', params: [found.id] })
  if (needs.length) {
    unit.add({
      sql: `INSERT INTO programme_planning_entry_needs (entry_id, term_id, level, created_at, updated_at)
            SELECT ?, t.id, json_extract(n.value, '$.level'), ?, ? FROM json_each(?) n JOIN core_terms t ON t.id = json_extract(n.value, '$.termId')
            WHERE t.vocabulary_key = ? AND t.retired_at IS NULL`,
      params: [found.id, nowMs(), nowMs(), JSON.stringify(needs), TECH_NEED],
    }).expect(needs.length, { code: 'programme-planning.entry.need', reason: 'One of the needs is not on the list of tech needs.' })
  }
  unit.audit({ action: 'update', record: ['programme-planning.entry', found.id], detail: { needs: needs.length } })
}

/** PP-02: the entry's own collections, replaced as a set; once accepted they are its production's. */
export async function setCollections(unit: UnitView, id: string | undefined, input: z.infer<typeof collectionsInput>): Promise<void> {
  const found = await findEntry(id)
  open(found)
  if (found.productionId) refuse('programme-planning.entry.production-owns', 'Its collections are now the production\'s.', { status: 409, remedy: 'Change them on the production.' })
  const ids = JSON.stringify([...new Set(input.collectionIds)])
  touchPlan(unit, found.planId)
  unit.add({
    sql: `UPDATE programme_planning_entries SET collection_ids = ?, updated_at = ? WHERE id = ? AND state IN ('candidate', 'accepted') AND production_id IS NULL
      AND json_array_length(?) = (SELECT count(*) FROM core_collections c WHERE c.id IN (SELECT value FROM json_each(?)) AND c.state <> 'archived'
        AND (c.season_id IS NULL OR c.season_id = (SELECT season_id FROM programme_planning_plans WHERE id = ?)))`,
    params: [ids, nowMs(), found.id, ids, ids, found.planId],
  }).expect(1, { code: 'programme-planning.entry.collection', reason: 'One of the collections is not one this season\'s shows can be in.', remedy: 'Choose from the season\'s collections or those of no season.' })
  unit.audit({ action: 'update', record: ['programme-planning.entry', found.id], detail: { collections: JSON.parse(ids).length } })
}
