// Positions (spec part 2 and PD-01): the theatre's jobs on a production, each in a core.department term
// of kind production (R3-07), marked lead or not. Seeded once when the module is switched on; edited,
// sorted, archived and restored after. A department in use cannot be deleted, because the column refers to it.
import { z } from 'zod'
import { all, first, newId, nowMs, refuse } from '#kit'
import type { UnitView } from '#kit'
import { listTerms } from '#modules/core'
import { DEPARTMENT_VOCABULARY, LIMITS } from '../shared/productions'
import type { PositionRow } from '../shared/productions'

// The seed (part 2): name, department slug, lead, credit section slug, per character.
const SEED: readonly (readonly [string, string, boolean, string, boolean?])[] = [
  ['Producer', 'production', true, 'production-team'],
  ['Director', 'creative', true, 'creative-team'],
  ['Assistant director', 'creative', false, 'creative-team'],
  ['Production manager', 'production', true, 'production-team'],
  ['Stage manager', 'stage-management', true, 'production-team'],
  ['Deputy stage manager', 'stage-management', false, 'production-team'],
  ['Assistant stage manager', 'stage-management', false, 'production-team'],
  ['Lighting designer', 'lighting', false, 'creative-team'],
  ['Sound designer', 'sound', false, 'creative-team'],
  ['Set designer', 'set', false, 'creative-team'],
  ['Costume designer', 'costume', false, 'creative-team'],
  ['Musical director', 'music', false, 'creative-team'],
  ['Choreographer', 'creative', false, 'creative-team'],
  ['Technician', 'lighting', false, 'crew'],
  ['Cast member', 'cast', false, 'cast', true],
]

const seedKey = (name: string) => name.toLowerCase().replaceAll(' ', '-')

/** Seeds the fifteen positions; a seed key already used, a name taken or a department retired is skipped. */
export async function seedPositions(unit: UnitView): Promise<void> {
  const [departments, sections] = await Promise.all([listTerms(DEPARTMENT_VOCABULARY), listTerms('core.credit-section')])
  const bySlug = (terms: { slug: string, id: string }[], slug: string) => terms.find(t => t.slug === slug)?.id ?? null
  const at = nowMs()
  SEED.forEach(([name, department, lead, section, perCharacter], i) => {
    const departmentId = bySlug(departments, department)
    if (!departmentId) return
    unit.add({
      sql: `INSERT INTO productions_positions (id, name, department_term_id, lead, credit_section_term_id, per_character, sort, seed_key, created_at, updated_at)
            SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
            WHERE NOT EXISTS (SELECT 1 FROM productions_positions WHERE seed_key = ? OR (name = ? AND archived_at IS NULL))`,
      params: [newId('ppos'), name, departmentId, lead ? 1 : 0, bySlug(sections, section), perCharacter ? 1 : 0, i + 1, seedKey(name), at, at, seedKey(name), name],
    })
  })
}

const fields = z.object({
  name: z.string().trim().min(1).max(LIMITS.positionName),
  departmentTermId: z.string().min(1),
  lead: z.boolean(),
  creditRole: z.string().trim().max(LIMITS.creditRole).transform(v => v || null).nullable().optional(),
  creditSectionTermId: z.string().min(1).nullable().optional(),
  perCharacter: z.boolean(),
  requirements: z.array(z.string().min(1)).max(LIMITS.requirements),
})
export const positionInput = fields.extend({ lead: fields.shape.lead.default(false), perCharacter: fields.shape.perCharacter.default(false), requirements: fields.shape.requirements.default([]) })
// Without defaults: a patch that leaves a field out leaves it as it is.
export const positionPatch = fields.partial().extend({
  sort: z.number().int().min(0).optional(),
  archived: z.boolean().optional(),
})

type Row = Omit<PositionRow, 'lead' | 'perCharacter' | 'requirements' | 'archived'> & { lead: number, perCharacter: number, requirements: string, archivedAt: number | null }
const SELECT = `SELECT p.id, p.name, p.department_term_id AS departmentTermId, d.slug AS departmentSlug, d.label AS departmentLabel, p.lead,
    p.credit_role AS creditRole, p.credit_section_term_id AS creditSectionTermId, p.per_character AS perCharacter, p.requirements, p.sort, p.archived_at AS archivedAt
  FROM productions_positions p JOIN core_terms d ON d.id = p.department_term_id`
const shape = ({ lead, perCharacter, requirements, archivedAt, ...r }: Row): PositionRow =>
  ({ ...r, lead: !!lead, perCharacter: !!perCharacter, requirements: JSON.parse(requirements) as string[], archived: archivedAt !== null })

/** Every position, in the department vocabulary's order, then by sort; archived ones last. */
export async function listPositions(): Promise<PositionRow[]> {
  return (await all<Row>(`${SELECT} ORDER BY p.archived_at IS NOT NULL, d.sort, d.id, p.sort, p.name COLLATE NOCASE`)).map(shape)
}

export async function requirePosition(id: string): Promise<PositionRow> {
  const row = await first<Row>(`${SELECT} WHERE p.id = ?`, id)
  if (!row) refuse('core.not-found', 'There is no such position.', { status: 404 })
  return shape(row!)
}

const NAME_TAKEN = { code: 'productions.position.name-taken', reason: 'Another position already has that name.', remedy: 'Choose another name, or restore the archived one.', fields: { name: 'Already taken.' } }

/** R3-07: a position belongs to a production department; its credit section, if any, is a live one. */
async function checkTerms(input: { departmentTermId?: string, creditSectionTermId?: string | null }): Promise<void> {
  if (input.departmentTermId && !(await listTerms(DEPARTMENT_VOCABULARY, { group: 'production' })).some(t => t.id === input.departmentTermId))
    refuse('productions.position.department', 'That is not one of the production departments.', { status: 422, fields: { departmentTermId: 'Choose a production department.' } })
  if (input.creditSectionTermId && !(await listTerms('core.credit-section')).some(t => t.id === input.creditSectionTermId))
    refuse('productions.position.section', 'That credit section does not exist.', { status: 422, fields: { creditSectionTermId: 'Choose a credit section.' } })
}

export async function addPosition(unit: UnitView, input: z.infer<typeof positionInput>): Promise<string> {
  await checkTerms(input)
  const id = newId('ppos')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO productions_positions (id, name, department_term_id, lead, credit_role, credit_section_term_id, per_character, requirements, sort, created_at, updated_at)
          SELECT ?, ?, ?, ?, ?, ?, ?, ?, coalesce((SELECT max(sort) FROM productions_positions WHERE department_term_id = ?), 0) + 1, ?, ?
          WHERE NOT EXISTS (SELECT 1 FROM productions_positions WHERE name = ? AND archived_at IS NULL)`,
    params: [id, input.name, input.departmentTermId, input.lead ? 1 : 0, input.creditRole ?? null, input.creditSectionTermId ?? null, input.perCharacter ? 1 : 0, JSON.stringify(input.requirements), input.departmentTermId, at, at, input.name],
  }).expect(1, NAME_TAKEN)
  unit.audit({ action: 'create', record: ['productions.position', id], detail: { lead: input.lead } })
  return id
}

const COLUMNS = { name: 'name', departmentTermId: 'department_term_id', lead: 'lead', creditRole: 'credit_role', creditSectionTermId: 'credit_section_term_id', perCharacter: 'per_character', sort: 'sort' } as const
const stored = (key: keyof typeof COLUMNS, value: unknown) => typeof value === 'boolean' ? (value ? 1 : 0) : value ?? null

/** Changes, sorts, archives or restores a position. A restore is refused when an unarchived one has its name. */
export async function changePosition(unit: UnitView, position: PositionRow, patch: z.infer<typeof positionPatch>): Promise<void> {
  await checkTerms(patch)
  const sets: string[] = []
  const params: unknown[] = []
  for (const key of Object.keys(COLUMNS) as (keyof typeof COLUMNS)[]) {
    if (patch[key] === undefined) continue
    sets.push(`${COLUMNS[key]} = ?`)
    params.push(stored(key, patch[key]))
  }
  if (patch.requirements) {
    sets.push('requirements = ?')
    params.push(JSON.stringify(patch.requirements))
  }
  if (patch.archived !== undefined) {
    sets.push('archived_at = ?')
    params.push(patch.archived ? nowMs() : null)
  }
  if (!sets.length) return
  const name = patch.name ?? position.name
  unit.add({
    sql: `UPDATE productions_positions SET ${sets.join(', ')}, updated_at = ? WHERE id = ?
          AND (? = 1 OR NOT EXISTS (SELECT 1 FROM productions_positions o WHERE o.id <> productions_positions.id AND o.name = ? AND o.archived_at IS NULL))`,
    params: [...params, nowMs(), position.id, patch.archived ? 1 : 0, name],
  }).expect(1, NAME_TAKEN)
  unit.audit({ action: 'update', record: ['productions.position', position.id], detail: { fields: Object.keys(patch) } })
}
