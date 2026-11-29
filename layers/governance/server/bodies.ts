// GV-01 Bodies (part 2): a committee or a board, with posts. Archiving one hides it from the public
// page and refuses new terms on its posts; its history stays.
import { z } from 'zod'
import { all, first, newId, nowMs, refuse } from '#kit'
import type { UnitView } from '#kit'
import { LIMITS, MEETING_LIMITS } from '../shared/governance'
import type { BodyRow } from '../shared/governance'
import { optionalText, patchSets } from './patch'

export const bodyInput = z.object({
  name: z.string().trim().min(1).max(LIMITS.bodyName),
  description: optionalText(LIMITS.bodyDescription),
  listed: z.boolean().default(true),
})
export const bodyPatch = bodyInput.partial().extend({
  sort: z.number().int().min(0).optional(),
  archived: z.boolean().optional(),
  quorum: z.number().int().min(1).max(MEETING_LIMITS.quorum).nullable().optional(),
  minutesPostId: z.string().min(1).nullable().optional(),
})

type Row = Omit<BodyRow, 'listed' | 'archived'> & { listed: number, archivedAt: number | null }
const SELECT = 'SELECT id, name, description, listed, sort_order AS sort, archived_at AS archivedAt, quorum, minutes_post_id AS minutesPostId FROM governance_bodies'
const shape = ({ listed, archivedAt, ...r }: Row): BodyRow => ({ ...r, listed: !!listed, archived: archivedAt !== null })

export async function listBodies(): Promise<BodyRow[]> {
  return (await all<Row>(`${SELECT} ORDER BY archived_at IS NOT NULL, sort_order, name COLLATE NOCASE`)).map(shape)
}

export async function requireBody(id: string): Promise<BodyRow> {
  const row = await first<Row>(`${SELECT} WHERE id = ?`, id)
  if (!row) refuse('core.not-found', 'There is no such body.', { status: 404 })
  return shape(row!)
}

const NAME_TAKEN = { code: 'governance.body.name-taken', reason: 'Another body already has that name.', remedy: 'Choose another name, or restore the archived one.' }

export async function addBody(unit: UnitView, input: z.infer<typeof bodyInput>): Promise<string> {
  const id = newId('gvb')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO governance_bodies (id, name, description, listed, sort_order, created_at, updated_at)
          SELECT ?, ?, ?, ?, coalesce((SELECT max(sort_order) FROM governance_bodies), 0) + 1, ?, ?
          WHERE NOT EXISTS (SELECT 1 FROM governance_bodies WHERE name = ? AND archived_at IS NULL)`,
    params: [id, input.name, input.description ?? null, input.listed ? 1 : 0, at, at, input.name],
  }).expect(1, NAME_TAKEN)
  unit.audit({ action: 'create', record: ['governance.body', id], detail: {} })
  return id
}

const COLUMNS = { name: 'name', description: 'description', listed: 'listed', sort: 'sort_order', quorum: 'quorum', minutesPostId: 'minutes_post_id' } as const

/** M5, M6: a quorum no larger than the body's seats, and a minutes post of this body. */
async function checkMeetingFields(body: BodyRow, patch: z.infer<typeof bodyPatch>): Promise<void> {
  if (patch.quorum) {
    const seats = (await first<{ n: number | null }>('SELECT sum(seats) AS n FROM governance_posts WHERE body_id = ? AND archived_at IS NULL', body.id))?.n ?? 0
    if (patch.quorum > seats) refuse('governance.body.quorum-too-large', `The quorum cannot be more than the body's ${seats} seats.`, { status: 422, fields: { quorum: 'Fewer than the seats in total.' } })
  }
  if (patch.minutesPostId && !await first('SELECT 1 FROM governance_posts WHERE id = ? AND body_id = ? AND archived_at IS NULL', patch.minutesPostId, body.id))
    refuse('governance.body.no-post', 'There is no such post in this body.', { status: 422, fields: { minutesPostId: 'Choose one of its posts.' } })
}

export async function changeBody(unit: UnitView, body: BodyRow, patch: z.infer<typeof bodyPatch>): Promise<void> {
  await checkMeetingFields(body, patch)
  const { sets, params } = patchSets(patch, COLUMNS)
  if (!sets.length) return
  unit.add({
    sql: `UPDATE governance_bodies SET ${sets.join(', ')}, updated_at = ? WHERE id = ?
          AND (? = 1 OR NOT EXISTS (SELECT 1 FROM governance_bodies o WHERE o.id <> governance_bodies.id AND o.name = ? AND o.archived_at IS NULL))`,
    params: [...params, nowMs(), body.id, patch.archived ? 1 : 0, patch.name ?? body.name],
  }).expect(1, NAME_TAKEN)
  unit.audit({ action: 'update', record: ['governance.body', body.id], detail: { fields: Object.keys(patch) } })
}
