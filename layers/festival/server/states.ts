// A festival's life cycle (part 3, FS-2 to FS-5): announce, withdraw, archive and bring back. Each
// move is a conditional write with the rule on the statement, so two at once cannot both land.
import { all, first, nowMs, refuse, today } from '#kit'
import type { UnitView } from '#kit'
import { daysOf, seasonById } from './festivals'
import { timing } from '../shared/festival'
import type { FestivalRow } from './festivals'

const CHANGED = { code: 'festival.changed', reason: 'Someone else changed this festival just now.', remedy: 'Reload the page and try again.' }
const READY = `EXISTS (SELECT 1 FROM core_seasons s WHERE s.id = festival_festivals.season_id AND s.state = 'published')
  AND EXISTS (SELECT 1 FROM festival_days d WHERE d.festival_id = festival_festivals.id)`

function announced(unit: UnitView, row: FestivalRow, by: 'hand' | 'system'): void {
  unit.audit({ action: 'state', record: ['festival.festival', row.id], detail: { from: row.state, to: 'announced', by } })
  unit.announce('festival.festival.announced', { festivalId: row.id, seasonId: row.seasonId }, { record: ['festival.festival', row.id] })
}

/** FS-2: the season is published and the festival has a day. `announced_at` is set once. */
export async function announce(unit: UnitView, row: FestivalRow): Promise<void> {
  if (row.state !== 'draft') refuse('festival.not-draft', 'Only a festival not yet announced can be announced.', { status: 409 })
  const season = await seasonById(row.seasonId)
  if (season.state !== 'published') refuse('festival.season-not-published', 'The season is not published yet.', { status: 409, remedy: 'Publish the season first, then announce its festival.' })
  if (!(await daysOf(row.id)).length) refuse('festival.no-days', 'The festival has no days yet.', { status: 409, remedy: 'Choose its days first.' })
  unit.add({ sql: `UPDATE festival_festivals SET state = 'announced', announced_at = coalesce(announced_at, ?1), updated_at = ?1 WHERE id = ?2 AND state = 'draft' AND ${READY}`, params: [nowMs(), row.id] })
    .expect(1, CHANGED)
  announced(unit, row, 'hand')
}

/** FS-3: back to draft only before the first festival day begins. */
export async function withdraw(unit: UnitView, row: FestivalRow): Promise<void> {
  if (row.state !== 'announced') refuse('festival.not-announced', 'Only an announced festival can be withdrawn.', { status: 409 })
  const on = await today()
  if (timing(await daysOf(row.id), on).started) refuse('festival.started', 'The festival has begun, so its timetable stays public.', { status: 409, remedy: 'Cancel or change its performances instead.' })
  unit.add({ sql: `UPDATE festival_festivals SET state = 'draft', updated_at = ?1 WHERE id = ?2 AND state = 'announced'
      AND NOT EXISTS (SELECT 1 FROM festival_days d WHERE d.festival_id = ?2 AND d.operating_day <= ?3)`, params: [nowMs(), row.id, on] })
    .expect(1, CHANGED)
  unit.audit({ action: 'state', record: ['festival.festival', row.id], detail: { from: 'announced', to: 'draft' } })
}

function archived(unit: UnitView, row: FestivalRow, by: 'hand' | 'season'): void {
  unit.audit({ action: 'state', record: ['festival.festival', row.id], detail: { from: row.state, to: 'archived', by } })
  unit.announce('festival.festival.archived', { festivalId: row.id, seasonId: row.seasonId }, { record: ['festival.festival', row.id] })
}

/** FS-4 by hand: once the festival is over. */
export async function archive(unit: UnitView, row: FestivalRow): Promise<void> {
  if (row.state === 'archived') return
  if (!timing(await daysOf(row.id), await today()).over) refuse('festival.not-over', 'A festival can be archived by hand only once it is over.', { status: 409, remedy: 'Withdraw its announcement instead, or wait until its last day has passed.' })
  unit.add({ sql: 'UPDATE festival_festivals SET state = \'archived\', archived_at = ?1, updated_at = ?1 WHERE id = ?2 AND state = ?3', params: [nowMs(), row.id, row.state] })
    .expect(1, CHANGED)
  archived(unit, row, 'hand')
}

/** FS-4 by the system: the season was archived. Nothing to do for one already archived. */
export async function archiveWithSeason(unit: UnitView, seasonId: string): Promise<void> {
  const row = await first<FestivalRow>('SELECT id, season_id AS seasonId, state FROM festival_festivals WHERE season_id = ? AND state <> \'archived\'', seasonId)
  if (!row) return
  unit.add({ sql: 'UPDATE festival_festivals SET state = \'archived\', archived_at = ?1, updated_at = ?1 WHERE id = ?2 AND state <> \'archived\'', params: [nowMs(), row.id] })
  archived(unit, row, 'season')
}

/** FS-5: an archived festival is announced again only while its season is not archived. */
export async function restore(unit: UnitView, row: FestivalRow): Promise<void> {
  if (row.state !== 'archived') refuse('festival.not-archived', 'Only an archived festival can be brought back.', { status: 409 })
  if ((await seasonById(row.seasonId)).state === 'archived') refuse('festival.season-archived', 'The season is archived.', { status: 409, remedy: 'Bring the season back first.' })
  unit.add({ sql: `UPDATE festival_festivals SET state = 'announced', archived_at = NULL, announced_at = coalesce(announced_at, ?1), updated_at = ?1
      WHERE id = ?2 AND state = 'archived' AND EXISTS (SELECT 1 FROM core_seasons s WHERE s.id = festival_festivals.season_id AND s.state <> 'archived')`, params: [nowMs(), row.id] })
    .expect(1, CHANGED)
  announced(unit, row, 'hand')
}

/** FS-2 with the plan: the season's draft festival opening with its programme, once ready. */
export async function openWithPlan(unit: UnitView, seasonId: string, also = ''): Promise<void> {
  const row = await first<FestivalRow>(`SELECT id, season_id AS seasonId, state FROM festival_festivals
    WHERE season_id = ? AND state = 'draft' AND opens = 'with-plan' AND ${READY} ${also}`, seasonId)
  if (!row) return
  unit.add({ sql: 'UPDATE festival_festivals SET state = \'announced\', announced_at = coalesce(announced_at, ?1), updated_at = ?1 WHERE id = ?2 AND state = \'draft\' AND opens = \'with-plan\'', params: [nowMs(), row.id] })
    .expect(1, CHANGED)
  announced(unit, row, 'system')
}

/** FS-2 when the season is published after its programme: a published production's scheduled date stands for the plan. */
export async function openWithSeason(unit: UnitView, seasonId: string): Promise<void> {
  await openWithPlan(unit, seasonId, `AND EXISTS (SELECT 1 FROM core_performances p JOIN core_productions pr ON pr.id = p.production_id
    WHERE pr.season_id = festival_festivals.season_id AND pr.state = 'published' AND p.state = 'scheduled')`)
}

/** FS-2 at a time: every draft festival opening at a time now passed, ready to announce. */
export async function openDue(unit: UnitView): Promise<number> {
  const at = nowMs()
  const due = await all<FestivalRow>(`SELECT id, season_id AS seasonId, state FROM festival_festivals
    WHERE state = 'draft' AND opens = 'at-time' AND opens_at <= ? AND ${READY}`, at)
  for (const row of due) {
    unit.add({ sql: 'UPDATE festival_festivals SET state = \'announced\', announced_at = coalesce(announced_at, ?1), updated_at = ?1 WHERE id = ?2 AND state = \'draft\'', params: [at, row.id] })
      .expect(1, CHANGED)
    announced(unit, row, 'system')
  }
  return due.length
}
