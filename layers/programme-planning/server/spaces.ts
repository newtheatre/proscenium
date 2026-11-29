// PP-23 and rules W4 and W8 (screen 11): which spaces the board shows and in what order, each one's
// changeover and the tech features it offers. A space with no profile is on the board after them.
import { z } from 'zod'
import { all, nowMs, useSetting } from '#kit'
import type { UnitView } from '#kit'
import { listTerms, turnaroundMs } from '#modules/core'
import { TECH_NEED } from '../shared/plans'
import type { PlanningSpace, PlanningSpaces } from '../shared/spaces'

const MINUTE = 60_000 // not-policy: a minute in milliseconds

export const spaceInput = z.object({
  onBoard: z.boolean().optional(),
  changeoverMinutes: z.number().int().min(0).max(720).nullable().optional(), // not-policy: the column's bounds
  featureIds: z.array(z.string()).max(60).optional(), // not-policy: a bound on one request
})
export const orderInput = z.object({ spaceIds: z.array(z.string()).min(1).max(60) }) // not-policy: a bound on one request

export const PERFORMABLE = `FROM core_spaces s JOIN core_venues v ON v.id = s.venue_id LEFT JOIN programme_planning_space_profiles pf ON pf.space_id = s.id
  WHERE s.state = 'active' AND s.performable = 1 AND v.state = 'active'`
/** The board's own order: profiles first by their place, then core's order for spaces never set up. */
export const BOARD_ORDER = 'ORDER BY pf.board_order IS NULL, pf.board_order, v.name, v.id, s.sort, s.name'

/** The setting's changeover and core's turnaround, in minutes. */
export async function changeoverRule(): Promise<{ fallback: number, turnaround: number }> {
  const fallback = await useSetting('programme-planning.board.changeover') as number
  return { fallback: Math.round(fallback / 60), turnaround: Math.round(await turnaroundMs() / MINUTE) } // not-policy: seconds to minutes
}

/** Every space a show can be put in, with its planning profile, and what the screen needs to explain it. */
export async function planningSpaces(): Promise<PlanningSpaces> {
  const rows = await all<Omit<PlanningSpace, 'featureIds' | 'onBoard'> & { onBoard: number | null, features: string | null }>(`SELECT s.id, s.name, v.name AS venue,
      coalesce(pf.on_board, 1) AS onBoard, pf.changeover_minutes AS changeoverMinutes,
      (SELECT json_group_array(f.term_id) FROM programme_planning_space_features f WHERE f.space_id = s.id) AS features
    ${PERFORMABLE} ${BOARD_ORDER}`)
  const spaces: PlanningSpace[] = rows.map(({ features, onBoard, ...r }) => ({ ...r, onBoard: !!onBoard, featureIds: features ? JSON.parse(features) as string[] : [] }))
  const [rule, needs] = [await changeoverRule(), await listTerms(TECH_NEED)]
  return { spaces, changeoverMinutes: rule.fallback, turnaroundMinutes: rule.turnaround, needs: needs.map(n => ({ id: n.id, label: n.label })) }
}

const SPACE = { code: 'programme-planning.space.unknown', reason: 'Choose a space that is in use and can hold performances.' }
const NEEDS = { code: 'programme-planning.space.feature', reason: 'One of the features is not on the list of tech needs.' }

function ensureProfile(unit: UnitView, spaceId: string): void {
  unit.add({
    sql: `INSERT INTO programme_planning_space_profiles (space_id, on_board, board_order, created_at, updated_at)
          SELECT ?, 1, (SELECT count(*) FROM programme_planning_space_profiles), ?, ? WHERE EXISTS (SELECT 1 FROM core_spaces WHERE id = ? AND state = 'active' AND performable = 1)
          ON CONFLICT (space_id) DO NOTHING`,
    params: [spaceId, nowMs(), nowMs(), spaceId],
  })
}

/** One space's place on the board, its changeover and its features, each changed only when given. */
export function saveSpace(unit: UnitView, spaceId: string, input: z.infer<typeof spaceInput>): void {
  ensureProfile(unit, spaceId)
  const sets: string[] = []
  const params: unknown[] = []
  if (input.onBoard !== undefined) {
    sets.push('on_board = ?')
    params.push(input.onBoard ? 1 : 0)
  }
  if (input.changeoverMinutes !== undefined) {
    sets.push('changeover_minutes = ?')
    params.push(input.changeoverMinutes)
  }
  unit.add({ sql: `UPDATE programme_planning_space_profiles SET ${[...sets, 'updated_at = ?'].join(', ')} WHERE space_id = ?`, params: [...params, nowMs(), spaceId] }).expect(1, SPACE)
  if (input.featureIds) {
    const ids = [...new Set(input.featureIds)]
    unit.add({ sql: 'DELETE FROM programme_planning_space_features WHERE space_id = ?', params: [spaceId] })
    if (ids.length) {
      unit.add({
        sql: `INSERT INTO programme_planning_space_features (space_id, term_id, created_at, updated_at)
              SELECT ?, t.id, ?, ? FROM core_terms t WHERE t.id IN (SELECT value FROM json_each(?)) AND t.vocabulary_key = ? AND t.retired_at IS NULL`,
        params: [spaceId, nowMs(), nowMs(), JSON.stringify(ids), TECH_NEED],
      }).expect(ids.length, NEEDS)
    }
  }
  unit.audit({ action: 'update', record: ['core.space', spaceId], detail: { onBoard: input.onBoard ?? null, changeoverMinutes: input.changeoverMinutes ?? null, features: input.featureIds?.length ?? null } })
}

/** The board's order of spaces, as listed; every one gets a profile so the order holds. */
export function orderSpaces(unit: UnitView, spaceIds: readonly string[]): void {
  const ids = [...new Set(spaceIds)]
  for (const id of ids) ensureProfile(unit, id)
  unit.add({
    sql: `UPDATE programme_planning_space_profiles SET board_order = (SELECT o.key FROM json_each(?) o WHERE o.value = space_id), updated_at = ?
          WHERE space_id IN (SELECT value FROM json_each(?))`,
    params: [JSON.stringify(ids), nowMs(), JSON.stringify(ids)],
  }).expect(ids.length, SPACE)
  ids.forEach((id, place) => unit.audit({ action: 'update', record: ['core.space', id], detail: { boardOrder: place } }))
}
