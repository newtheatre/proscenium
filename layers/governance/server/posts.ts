// GV-01 Posts (part 2): an office in a body, with seats, a term rule, the requirements a holder must
// meet and a role address. A key is a content token's handle, so it is unique and never reused.
import { z } from 'zod'
import { all, first, newId, nowMs, refuse, useSetting } from '#kit'
import type { UnitView } from '#kit'
import { LIMITS, POST_KEY, TERM_RULES } from '../shared/governance'
import type { PostRow } from '../shared/governance'
import { optionalText, patchSets } from './patch'

const fields = {
  key: z.string().trim().toLowerCase().min(1).max(LIMITS.postKey).regex(POST_KEY),
  name: z.string().trim().min(1).max(LIMITS.postName),
  description: optionalText(LIMITS.postDescription),
  roleAddress: z.union([z.literal(''), z.email().max(LIMITS.roleAddress)]).transform(v => v || null).nullable().optional(),
  seats: z.number().int().min(1).max(LIMITS.seats).default(1),
  electable: z.boolean().default(false),
  termRule: z.enum(TERM_RULES),
  termDays: z.number().int().min(1).max(LIMITS.termDays).nullable().optional(),
  requirements: z.array(z.string().min(1)).max(LIMITS.requirements).default([]),
  listed: z.boolean().default(true),
}
export const postInput = z.object(fields)
export const postPatch = z.object(fields).partial().extend({
  sort: z.number().int().min(0).optional(),
  archived: z.boolean().optional(),
})

type Row = Omit<PostRow, 'electable' | 'requirements' | 'listed' | 'archived'> & { electable: number, requirements: string, listed: number, archivedAt: number | null }
const SELECT = `SELECT id, body_id AS bodyId, key, name, description, role_address AS roleAddress, seats, electable, term_rule AS termRule,
  term_days AS termDays, requirements, listed, sort_order AS sort, archived_at AS archivedAt FROM governance_posts`
const shape = ({ electable, requirements, listed, archivedAt, ...r }: Row): PostRow =>
  ({ ...r, electable: !!electable, requirements: JSON.parse(requirements) as string[], listed: !!listed, archived: archivedAt !== null })

/** A body's posts in constitution order, archived ones last; every body's when none is named. */
export async function listPostRows(options: { bodyId?: string, electable?: boolean } = {}): Promise<PostRow[]> {
  const where: string[] = []
  const params: unknown[] = []
  if (options.bodyId) {
    where.push('body_id = ?')
    params.push(options.bodyId)
  }
  if (options.electable !== undefined) {
    where.push('electable = ?')
    params.push(options.electable ? 1 : 0)
  }
  const rows = await all<Row>(`${SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY archived_at IS NOT NULL, sort_order, name COLLATE NOCASE`, ...params)
  return rows.map(shape)
}

export async function requirePost(id: string): Promise<PostRow> {
  const row = await first<Row>(`${SELECT} WHERE id = ?`, id)
  if (!row) refuse('core.not-found', 'There is no such post.', { status: 404 })
  return shape(row!)
}

const KEY_TAKEN = { code: 'governance.post.key-taken', reason: 'Another post already uses that key.', remedy: 'Choose another key.' }

/** GV-01.2: refused inline; the write's own predicate still guards two saves at once. */
async function refuseTakenKey(key: string, except = ''): Promise<void> {
  if (await first('SELECT 1 FROM governance_posts WHERE key = ? AND id <> ?', key, except))
    refuse(KEY_TAKEN.code, KEY_TAKEN.reason, { status: 409, remedy: KEY_TAKEN.remedy, fields: { key: 'Already taken.' } })
}

/** GV-01.3 and the days rule: the rule's own field is set exactly when it applies. */
async function checkRule(rule: PostRow['termRule'], days: number | null | undefined): Promise<void> {
  if (rule === 'days' && !days) refuse('governance.post.days-needed', 'Say how many days a term lasts.', { status: 422, fields: { termDays: 'Needed for this rule.' } })
  if (rule === 'year_end' && !(await useSetting('core.organisation.year-end')))
    refuse('governance.post.year-end-unset', 'The theatre has not set its committee year end.', { status: 422, remedy: 'An admin sets it in Admin, on the Theatre page.', fields: { termRule: 'Set the year end first.' } })
}

export async function addPost(unit: UnitView, bodyId: string, input: z.infer<typeof postInput>): Promise<string> {
  await checkRule(input.termRule, input.termDays)
  await refuseTakenKey(input.key)
  const id = newId('gvp')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO governance_posts (id, body_id, key, name, description, role_address, seats, electable, term_rule, term_days, requirements, listed, sort_order, created_at, updated_at)
          SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, coalesce((SELECT max(sort_order) FROM governance_posts WHERE body_id = ?), 0) + 1, ?, ?
          WHERE NOT EXISTS (SELECT 1 FROM governance_posts WHERE key = ?)`,
    params: [id, bodyId, input.key, input.name, input.description ?? null, input.roleAddress ?? null, input.seats, input.electable ? 1 : 0, input.termRule,
      input.termRule === 'days' ? input.termDays : null, JSON.stringify(input.requirements), input.listed ? 1 : 0, bodyId, at, at, input.key],
  }).expect(1, KEY_TAKEN)
  unit.audit({ action: 'create', record: ['governance.post', id], detail: { bodyId, seats: input.seats, termRule: input.termRule } })
  return id
}

const COLUMNS = {
  key: 'key', name: 'name', description: 'description', roleAddress: 'role_address', seats: 'seats', electable: 'electable',
  termRule: 'term_rule', termDays: 'term_days', requirements: 'requirements', listed: 'listed', sort: 'sort_order',
} as const

export async function changePost(unit: UnitView, post: PostRow, patch: z.infer<typeof postPatch>): Promise<void> {
  const rule = patch.termRule ?? post.termRule
  if (patch.termRule !== undefined || patch.termDays !== undefined) await checkRule(rule, patch.termDays === undefined ? post.termDays : patch.termDays)
  if (patch.key) await refuseTakenKey(patch.key, post.id)
  const { sets, params } = patchSets({ ...patch, ...(rule === 'days' ? {} : { termDays: null }) }, COLUMNS)
  if (!sets.length) return
  unit.add({
    sql: `UPDATE governance_posts SET ${sets.join(', ')}, updated_at = ? WHERE id = ?
          AND NOT EXISTS (SELECT 1 FROM governance_posts o WHERE o.id <> governance_posts.id AND o.key = ?)`,
    params: [...params, nowMs(), post.id, patch.key ?? post.key],
  }).expect(1, KEY_TAKEN)
  unit.audit({ action: 'update', record: ['governance.post', post.id], detail: { fields: Object.keys(patch) } })
}
