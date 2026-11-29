// Production templates (part 2 and 3, PD-11): named lists of tasks and milestones, each dated from an
// anchor and optionally closing itself. One default per kind of production; archived ones stay on the
// tasks made from them. The "Main house play" template is seeded as a starting point to edit.
import { z } from 'zod'
import { all, first, newId, nowMs, refuse } from '#kit'
import type { Actor, UnitView } from '#kit'
import { ANCHORS, LIMITS, PRODUCTION_KINDS, TASK_KINDS } from '../shared/productions'
import type { TemplateDetail, TemplateItemRow, TemplateRow } from '../shared/productions'
import { ruleAvailable, validateRule } from './rules'

export const templateInput = z.object({
  name: z.string().trim().min(1).max(LIMITS.templateName),
  description: z.string().trim().max(LIMITS.templateDescription).transform(v => v || null).nullable().optional(),
  defaultForKind: z.enum(PRODUCTION_KINDS).nullable().optional(),
})
export const templatePatch = templateInput.partial().extend({ archived: z.boolean().optional() })

export const itemInput = z.object({
  kind: z.enum(TASK_KINDS),
  title: z.string().trim().min(1).max(LIMITS.itemTitle),
  detail: z.string().trim().max(LIMITS.itemDetail).transform(v => v || null).nullable().optional(),
  departmentTermId: z.string().min(1).nullable().optional(),
  ownerPositionId: z.string().min(1).nullable().optional(),
  anchor: z.enum(ANCHORS),
  offsetDays: z.number().int().min(-LIMITS.offsetDays).max(LIMITS.offsetDays),
  closesWhen: z.string().trim().max(LIMITS.itemTitle).transform(v => v || null).nullable().optional(),
})
export const itemPatch = itemInput.partial()
export const orderInput = z.object({ ids: z.array(z.string().min(1)).min(1).max(200) }) // not-policy: a template's ceiling

type Row = Omit<TemplateRow, 'archived'> & { archivedAt: number | null }
const SELECT = `SELECT t.id, t.name, t.description, t.default_for_kind AS defaultForKind, t.archived_at AS archivedAt,
  (SELECT count(*) FROM productions_template_items i WHERE i.template_id = t.id) AS items FROM productions_templates t`
const shape = ({ archivedAt, ...r }: Row): TemplateRow => ({ ...r, archived: archivedAt !== null })

export async function listTemplates(): Promise<TemplateRow[]> {
  return (await all<Row>(`${SELECT} ORDER BY t.archived_at IS NOT NULL, t.name COLLATE NOCASE`)).map(shape)
}

type ItemRow = Omit<TemplateItemRow, 'ruleAvailable'>
const ITEMS = `SELECT id, kind, title, detail, department_term_id AS departmentTermId, owner_position_id AS ownerPositionId, anchor, offset_days AS offsetDays,
  closes_when AS closesWhen, sort FROM productions_template_items`

export async function itemsOf(templateId: string): Promise<TemplateItemRow[]> {
  const rows = await all<ItemRow>(`${ITEMS} WHERE template_id = ? ORDER BY sort, id`, templateId)
  return Promise.all(rows.map(async r => ({ ...r, ruleAvailable: r.closesWhen ? await ruleAvailable(r.closesWhen) : true })))
}

export async function requireTemplate(id: string): Promise<TemplateDetail> {
  const row = await first<Row>(`${SELECT} WHERE t.id = ?`, id)
  if (!row) refuse('core.not-found', 'There is no such production template.', { status: 404 })
  return { ...shape(row!), itemList: await itemsOf(id) }
}

const DEFAULT_TAKEN = { code: 'productions.template.default-taken', reason: 'Another template is already the default for that kind of production.', remedy: 'Clear it there first.', fields: { defaultForKind: 'Already taken.' } }

export function addTemplate(unit: UnitView, actor: Actor, input: z.infer<typeof templateInput>): string {
  const id = newId('ptpl')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO productions_templates (id, name, description, default_for_kind, created_by, created_at, updated_at)
          SELECT ?, ?, ?, ?, ?, ?, ? WHERE ? IS NULL OR NOT EXISTS (SELECT 1 FROM productions_templates WHERE default_for_kind = ? AND archived_at IS NULL)`,
    params: [id, input.name, input.description ?? null, input.defaultForKind ?? null, actor.accountId ?? null, at, at, input.defaultForKind ?? null, input.defaultForKind ?? null],
  }).expect(1, DEFAULT_TAKEN)
  unit.audit({ action: 'create', record: ['productions.template', id], detail: { defaultForKind: input.defaultForKind ?? null } })
  return id
}

export function changeTemplate(unit: UnitView, template: TemplateRow, patch: z.infer<typeof templatePatch>): void {
  const kind = patch.defaultForKind === undefined ? template.defaultForKind : patch.defaultForKind
  const archived = patch.archived ?? template.archived
  unit.add({
    sql: `UPDATE productions_templates SET name = ?, description = ?, default_for_kind = ?, archived_at = ?, updated_at = ? WHERE id = ?
          AND (? IS NULL OR ? = 1 OR NOT EXISTS (SELECT 1 FROM productions_templates o WHERE o.id <> productions_templates.id AND o.default_for_kind = ? AND o.archived_at IS NULL))`,
    params: [patch.name ?? template.name, patch.description === undefined ? template.description : patch.description, kind, archived ? (template.archived ? 1 : nowMs()) : null, nowMs(), template.id, kind, archived ? 1 : 0, kind],
  }).expect(1, DEFAULT_TAKEN)
  unit.audit({ action: 'update', record: ['productions.template', template.id], detail: { fields: Object.keys(patch) } })
}

async function checkItem(input: Partial<z.infer<typeof itemInput>>): Promise<void> {
  await validateRule(input.closesWhen)
  if (input.ownerPositionId && !await first('SELECT 1 FROM productions_positions WHERE id = ?', input.ownerPositionId))
    refuse('productions.template.owner', 'That position does not exist.', { status: 422, fields: { ownerPositionId: 'Choose a position.' } })
  if (input.departmentTermId && !await first('SELECT 1 FROM core_terms WHERE id = ? AND vocabulary_key = \'core.department\'', input.departmentTermId))
    refuse('productions.template.department', 'That department does not exist.', { status: 422, fields: { departmentTermId: 'Choose a department.' } })
}

export async function addItem(unit: UnitView, templateId: string, input: z.infer<typeof itemInput>): Promise<string> {
  await checkItem(input)
  const id = newId('ptpi')
  unit.add({
    sql: `INSERT INTO productions_template_items (id, template_id, kind, title, detail, department_term_id, owner_position_id, anchor, offset_days, closes_when, sort)
          SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, coalesce((SELECT max(sort) FROM productions_template_items WHERE template_id = ?), 0) + 1`,
    params: [id, templateId, input.kind, input.title, input.detail ?? null, input.departmentTermId ?? null, input.ownerPositionId ?? null, input.anchor, input.offsetDays, input.closesWhen ?? null, templateId],
  })
  unit.audit({ action: 'update', record: ['productions.template', templateId], detail: { item: id } })
  return id
}

const ITEM_COLUMNS = { kind: 'kind', title: 'title', detail: 'detail', departmentTermId: 'department_term_id', ownerPositionId: 'owner_position_id', anchor: 'anchor', offsetDays: 'offset_days', closesWhen: 'closes_when' } as const

export async function changeItem(unit: UnitView, templateId: string, itemId: string, patch: z.infer<typeof itemPatch>): Promise<void> {
  await checkItem(patch)
  const keys = (Object.keys(ITEM_COLUMNS) as (keyof typeof ITEM_COLUMNS)[]).filter(k => patch[k] !== undefined)
  if (!keys.length) return
  unit.add({
    sql: `UPDATE productions_template_items SET ${keys.map(k => `${ITEM_COLUMNS[k]} = ?`).join(', ')} WHERE id = ? AND template_id = ?`,
    params: [...keys.map(k => patch[k] ?? null), itemId, templateId],
  }).expect(1, { code: 'core.not-found', reason: 'There is no such item on this template.' })
  unit.audit({ action: 'update', record: ['productions.template', templateId], detail: { item: itemId } })
}

/** Removing an item keeps the tasks made from it: they keep their dates and stop following the anchor. */
export function removeItem(unit: UnitView, templateId: string, itemId: string): void {
  unit.add({ sql: 'UPDATE productions_tasks SET template_item_id = NULL WHERE template_item_id IN (SELECT id FROM productions_template_items WHERE id = ? AND template_id = ?)', params: [itemId, templateId] })
  unit.add({ sql: 'DELETE FROM productions_template_items WHERE id = ? AND template_id = ?', params: [itemId, templateId] })
    .expect(1, { code: 'core.not-found', reason: 'There is no such item on this template.' })
  unit.audit({ action: 'update', record: ['productions.template', templateId], detail: { removed: itemId } })
}

/** Dragging: the list names every item of the template once, in its new order. */
export async function orderItems(unit: UnitView, templateId: string, ids: string[]): Promise<void> {
  const have = (await all<{ id: string }>('SELECT id FROM productions_template_items WHERE template_id = ?', templateId)).map(r => r.id)
  if (have.length !== ids.length || new Set(ids).size !== ids.length || !ids.every(id => have.includes(id)))
    refuse('productions.template.order', 'The order must name every item of this template once.', { status: 409, remedy: 'Reload the page.' })
  unit.add({
    sql: 'UPDATE productions_template_items SET sort = (SELECT key + 1 FROM json_each(?) WHERE value = productions_template_items.id) WHERE template_id = ?',
    params: [JSON.stringify(ids), templateId],
  })
}

// The seed (part 3): title, kind, anchor, offset, owner position's seed key, closes when.
const MAIN_HOUSE: readonly (readonly [string, 'task' | 'milestone', typeof ANCHORS[number], number, string | null, string | null])[] = [
  ['Apply for the rights', 'task', 'first-performance', -120, 'producer', 'licence:secured'], // not-policy: seed data the theatre edits
  ['Rights secured', 'milestone', 'first-performance', -90, null, 'licence:secured'], // not-policy: seed data the theatre edits
  ['Team confirmed: stage manager', 'milestone', 'first-performance', -60, null, 'team:stage-manager'], // not-policy: seed data the theatre edits
  ['Poster approved', 'milestone', 'first-performance', -42, 'producer', 'core:poster'], // not-policy: seed data the theatre edits
  ['Production published', 'milestone', 'first-performance', -35, null, 'core:published'], // not-policy: seed data the theatre edits
  ['On sale', 'milestone', 'first-performance', -35, null, 'box-office:on-sale'], // not-policy: seed data the theatre edits
  ['Risk assessment signed off', 'milestone', 'first-performance', -14, 'production-manager', 'document:productions.risk-assessment'], // not-policy: seed data the theatre edits
  ['Technical rehearsal', 'milestone', 'first-performance', -2, null, 'call:technical'], // not-policy: seed data the theatre edits
  ['Dress rehearsal', 'milestone', 'first-performance', -1, null, 'call:dress'], // not-policy: seed data the theatre edits
  ['Get-out', 'milestone', 'last-performance', 0, 'production-manager', null], // not-policy: seed data the theatre edits
  ['All show reports submitted', 'milestone', 'last-performance', 2, 'stage-manager', 'reports:all-submitted'], // not-policy: seed data the theatre edits
  ['Royalty return sent', 'task', 'last-performance', 14, 'producer', 'licence:return-sent'], // not-policy: seed data the theatre edits
]

const position = '(SELECT id FROM productions_positions WHERE seed_key = ?)'

/** Seeds "Main house play" as the default for the theatre's own productions, once; after the positions. */
export function seedTemplate(unit: UnitView): void {
  const id = newId('ptpl')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO productions_templates (id, name, description, default_for_kind, seed_key, created_at, updated_at)
          SELECT ?, 'Main house play', 'A starting point: edit it to match how the theatre works.', CASE WHEN EXISTS (SELECT 1 FROM productions_templates WHERE default_for_kind = 'own' AND archived_at IS NULL) THEN NULL ELSE 'own' END, 'main-house-play', ?, ?
          WHERE NOT EXISTS (SELECT 1 FROM productions_templates WHERE seed_key = 'main-house-play')`,
    params: [id, at, at],
  })
  MAIN_HOUSE.forEach(([title, kind, anchor, offset, owner, rule], i) => {
    const team = rule?.startsWith('team:')
    unit.add({
      sql: `INSERT INTO productions_template_items (id, template_id, kind, title, owner_position_id, anchor, offset_days, closes_when, sort)
            SELECT ?, ?, ?, ?, ${position}, ?, ?, ${team ? `'team:' || ${position}` : '?'}, ?
            WHERE EXISTS (SELECT 1 FROM productions_templates WHERE id = ?)`,
      params: [newId('ptpi'), id, kind, title, owner, anchor, offset, team ? rule!.slice('team:'.length) : rule, i + 1, id],
    })
  })
  unit.audit({ action: 'create', record: ['productions.template', id], detail: { seed: 'main-house-play' } })
}
