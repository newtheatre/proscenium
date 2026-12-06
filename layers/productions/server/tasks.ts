// Tasks and milestones (part 3, PD-12 to PD-15): a production's dated to-do list, from a template or by
// hand, owned by a position or a person. The owner ticks their own; a lead manages the rest. Ticking is a
// claim, so two people at once record one.
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { all, can, first, newId, nowMs, refuse, today, useDb } from '#kit'
import type { Actor, UnitView } from '#kit'
import { inAccountScope } from '#kit/accounts'
import { accountLabel } from '#modules/core'
import { LIMITS, TASK_KINDS } from '../shared/productions'
import type { TaskRow } from '../shared/productions'
import { closeByRule, closeIfHolds, ruleAvailable, ruleHoldsNow, validateRule } from './rules'
import { anchorsOf, dueOn } from './task-dates'
import { itemsOf } from './templates'

const taskFields = z.object({
  title: z.string().trim().min(1).max(LIMITS.itemTitle),
  detail: z.string().trim().max(LIMITS.taskDetail).transform(v => v || null).nullable().optional(),
  ownerPositionId: z.string().min(1).nullable().optional(),
  ownerAccountId: z.string().min(1).nullable().optional(),
  dueOn: z.iso.date().nullable().optional(),
  closesWhen: z.string().trim().max(LIMITS.itemTitle).transform(v => v || null).nullable().optional(),
})
export const taskInput = taskFields.extend({ kind: z.enum(TASK_KINDS).default('task') })
  .refine(t => !(t.ownerPositionId && t.ownerAccountId), { path: ['ownerAccountId'], message: 'Choose a position or a person, not both.' })
export const taskPatch = taskFields.partial()
export const tickInput = z.object({
  to: z.enum(['done', 'not-needed', 'open']),
  reason: z.string().trim().max(LIMITS.reason).optional(),
}).refine(t => t.to !== 'not-needed' || !!t.reason, { path: ['reason'], message: 'Say why it is not needed.' })

export interface Task { id: string, productionId: string, state: string, ownerPositionId: string | null, ownerAccountId: string | null, closesWhen: string | null, doneBy: string | null }

export async function requireTask(productionId: string, id: string): Promise<Task> {
  const row = await first<Task>(`SELECT id, production_id AS productionId, state, owner_position_id AS ownerPositionId, owner_account_id AS ownerAccountId, closes_when AS closesWhen, done_by AS doneBy
    FROM productions_tasks WHERE id = ? AND production_id = ?`, id, productionId)
  if (!row) refuse('core.not-found', 'There is no such task.', { status: 404 })
  return row!
}

/**
 * PD-47, as SQL: the item aliased `item` of the template `template` is not yet made on the production `production`, and a task
 * of the same title made from another template is there. Each argument is an expression; binds nothing.
 */
export const DUPLICATE = (item: string, template: string, production: string) => `NOT EXISTS (SELECT 1 FROM productions_tasks m WHERE m.production_id = ${production} AND m.template_item_id = ${item}.id)
  AND EXISTS (SELECT 1 FROM productions_tasks k JOIN productions_template_items o ON o.id = k.template_item_id
    WHERE k.production_id = ${production} AND o.template_id <> ${template} AND lower(k.title) = lower(${item}.title))`

/** The titles of a template's items this production already has from another template (PD-47). */
async function duplicateTitles(productionId: string, templateId: string): Promise<Set<string>> {
  const rows = await all<{ title: string }>(`SELECT i.title FROM productions_template_items i WHERE i.template_id = ?2 AND ${DUPLICATE('i', '?2', '?1')}`, productionId, templateId)
  return new Set(rows.map(r => r.title.toLowerCase()))
}

/**
 * PD-12: one task per item not already made from it, dated from its anchor; the rules already true close at once.
 * PD-47: with `skipDuplicates`, an item whose title the production already has from another template is left out.
 */
export async function applyTemplate(unit: UnitView, actor: Actor | null, apply: { productionId: string, templateId: string, skipDuplicates?: boolean }): Promise<number> {
  const { productionId, templateId } = apply
  const made = new Set((await all<{ id: string }>('SELECT template_item_id AS id FROM productions_tasks WHERE production_id = ? AND template_item_id IS NOT NULL', productionId)).map(r => r.id))
  const skipped = apply.skipDuplicates ? await duplicateTitles(productionId, templateId) : new Set<string>()
  const items = (await itemsOf(templateId)).filter(i => !made.has(i.id) && !skipped.has(i.title.toLowerCase()))
  if (!items.length) return 0
  const anchors = await anchorsOf(productionId, await today())
  const at = nowMs()
  for (const i of items) {
    unit.add({
      sql: `INSERT INTO productions_tasks (id, production_id, template_item_id, kind, title, detail, department_term_id, owner_position_id, due_on, closes_when, sort, created_by, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [newId('ptsk'), productionId, i.id, i.kind, i.title, i.detail, i.departmentTermId, i.ownerPositionId, dueOn(i.anchor, i.offsetDays, anchors), i.closesWhen, i.sort, actor?.accountId ?? null, at],
    })
  }
  for (const ref of new Set(items.map(i => i.closesWhen).filter((r): r is string => !!r))) {
    const now = await ruleHoldsNow(productionId, ref)
    if (now?.holds && await ruleAvailable(ref)) closeByRule(unit, productionId, ref, now.sourceId)
  }
  unit.audit({ action: 'update', record: ['core.production', productionId], detail: { templateId, tasks: items.length } })
  return items.length
}

async function checkOwner(input: { ownerPositionId?: string | null, closesWhen?: string | null }): Promise<void> {
  await validateRule(input.closesWhen)
  if (input.ownerPositionId && !await first('SELECT 1 FROM productions_positions WHERE id = ?', input.ownerPositionId))
    refuse('productions.task.owner', 'That position does not exist.', { status: 422, fields: { ownerPositionId: 'Choose a position.' } })
}

/** A task added by hand: a typed date is pinned, so performances moving never shift it. */
export async function addTask(unit: UnitView, actor: Actor, productionId: string, input: z.infer<typeof taskInput>): Promise<string> {
  await checkOwner(input)
  const id = newId('ptsk')
  unit.add({
    sql: `INSERT INTO productions_tasks (id, production_id, kind, title, detail, owner_position_id, owner_account_id, due_on, due_pinned, closes_when, sort, created_by, created_at)
          SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, coalesce((SELECT max(sort) FROM productions_tasks WHERE production_id = ?), 0) + 1, ?, ?`,
    params: [id, productionId, input.kind, input.title, input.detail ?? null, input.ownerPositionId ?? null, input.ownerAccountId ?? null, input.dueOn ?? null, input.dueOn ? 1 : 0, input.closesWhen ?? null, productionId, actor.accountId ?? null, nowMs()],
  })
  await closeIfHolds(unit, productionId, id, input.closesWhen)
  unit.audit({ action: 'create', record: ['core.production', productionId], detail: { task: id } })
  return id
}

const PATCH_COLUMNS = { title: 'title', detail: 'detail', ownerPositionId: 'owner_position_id', ownerAccountId: 'owner_account_id', dueOn: 'due_on', closesWhen: 'closes_when' } as const

export async function changeTask(unit: UnitView, task: Task, patch: z.infer<typeof taskPatch>): Promise<void> {
  await checkOwner(patch)
  const keys = (Object.keys(PATCH_COLUMNS) as (keyof typeof PATCH_COLUMNS)[]).filter(k => patch[k] !== undefined)
  const owner = patch.ownerPositionId ? { owner_account_id: null } : patch.ownerAccountId ? { owner_position_id: null } : {}
  const sets = [...keys.map(k => `${PATCH_COLUMNS[k]} = ?`), ...Object.keys(owner).map(c => `${c} = NULL`), ...(patch.dueOn !== undefined ? [`due_pinned = ${patch.dueOn ? 1 : 0}`] : [])]
  if (!sets.length) return
  unit.add({ sql: `UPDATE productions_tasks SET ${sets.join(', ')} WHERE id = ?`, params: [...keys.map(k => patch[k] ?? null), task.id] })
    .expect(1, { code: 'productions.task.changed-elsewhere', reason: 'Someone changed this task just now.', remedy: 'Reload the page.' })
  if (patch.closesWhen && patch.closesWhen !== task.closesWhen) await closeIfHolds(unit, task.productionId, task.id, patch.closesWhen)
  unit.audit({ action: 'update', record: ['core.production', task.productionId], detail: { task: task.id, fields: keys } })
}

/** PD-15: the task's owner, by name or by a position they hold now on this production. */
async function ownsTask(accountId: string, task: Task): Promise<boolean> {
  if (task.ownerAccountId)
    return !!await useDb().get(sql`SELECT 1 FROM productions_tasks t WHERE t.id = ${task.id} AND ${inAccountScope('t.owner_account_id', accountId)}`)
  if (!task.ownerPositionId) return false
  const on = await today()
  return !!await useDb().get(sql`SELECT 1 FROM productions_team_members m WHERE m.production_id = ${task.productionId} AND m.position_id = ${task.ownerPositionId}
    AND m.joined_on <= ${on} AND (m.left_on IS NULL OR m.left_on >= ${on}) AND ${inAccountScope('m.account_id', accountId)}`)
}

const ALREADY = { code: 'productions.task.already-closed', reason: 'Someone has just closed this task.', remedy: 'Reload the page.' }

/** Who closed it by hand, so the toast's Undo works for them as well as for a lead. */
async function closedBy(accountId: string, task: Task): Promise<boolean> {
  return !!task.doneBy && !!await useDb().get(sql`SELECT 1 FROM productions_tasks t WHERE t.id = ${task.id} AND ${inAccountScope('t.done_by', accountId)}`)
}

async function mayTick(actor: Actor, task: Task, to: z.infer<typeof tickInput>['to']): Promise<boolean> {
  if ((await can(actor, 'productions.task.manage', ['core.production', task.productionId])).allowed) return true
  if (!actor.accountId) return false
  return to === 'open' ? closedBy(actor.accountId, task) : ownsTask(actor.accountId, task)
}

/** Done or not needed by its owner or a lead; reopened by a lead or whoever closed it. Each is a claim on the state. */
export async function tickTask(unit: UnitView, actor: Actor, task: Task, input: z.infer<typeof tickInput>): Promise<void> {
  if (!await mayTick(actor, task, input.to))
    refuse('productions.task.not-yours', input.to === 'open' ? 'Only a lead, or whoever closed it, can reopen a task.' : 'This task belongs to someone else.', { status: 403, remedy: 'Ask whoever it belongs to, or a lead.' })
  const at = nowMs()
  if (input.to === 'open') {
    unit.add({ sql: 'UPDATE productions_tasks SET state = \'open\', done_at = NULL, done_by = NULL, closed_by_rule = 0, rule_source_id = NULL, not_needed_reason = NULL WHERE id = ? AND state <> \'open\'', params: [task.id] })
      .expect(1, { code: 'productions.task.already-open', reason: 'This task is already open.', remedy: 'Reload the page.' })
  }
  else if (input.to === 'done') {
    unit.add({ sql: 'UPDATE productions_tasks SET state = \'done\', done_at = ?, done_by = ? WHERE id = ? AND state = \'open\'', params: [at, actor.accountId ?? null, task.id] }).expect(1, ALREADY)
  }
  else {
    unit.add({ sql: 'UPDATE productions_tasks SET state = \'not-needed\', not_needed_reason = ?, done_by = ? WHERE id = ? AND state = \'open\'', params: [input.reason, actor.accountId ?? null, task.id] }).expect(1, ALREADY)
  }
  unit.audit({ action: 'update', record: ['core.production', task.productionId], detail: { task: task.id, to: input.to } })
}

type Row = Omit<TaskRow, 'duePinned' | 'closedByRule' | 'ruleAvailable' | 'mine' | 'canWork' | 'ownerName'> & { duePinned: number, closedByRule: number }

/** S2: the production's tasks, undated last, with whether the viewer may tick each. */
export async function tasksOf(actor: Actor, productionId: string): Promise<TaskRow[]> {
  const rows = await all<Row>(`SELECT t.id, t.kind, t.title, t.detail, t.department_term_id AS departmentTermId, t.owner_position_id AS ownerPositionId, p.name AS ownerPositionName,
      t.owner_account_id AS ownerAccountId, t.due_on AS dueOn, t.due_pinned AS duePinned, t.state, t.closes_when AS closesWhen, t.closed_by_rule AS closedByRule,
      t.done_at AS doneAt, t.not_needed_reason AS notNeededReason
    FROM productions_tasks t LEFT JOIN productions_positions p ON p.id = t.owner_position_id
    WHERE t.production_id = ? ORDER BY t.due_on IS NULL, t.due_on, t.sort, t.id`, productionId)
  const manager = !!(await can(actor, 'productions.task.manage', ['core.production', productionId])).allowed
  return Promise.all(rows.map(async (r) => {
    const task = { id: r.id, productionId, state: r.state, ownerPositionId: r.ownerPositionId, ownerAccountId: r.ownerAccountId, closesWhen: r.closesWhen, doneBy: null }
    const mine = !!actor.accountId && await ownsTask(actor.accountId, task)
    return {
      ...r,
      ownerName: r.ownerAccountId ? await accountLabel(r.ownerAccountId) : null,
      duePinned: !!r.duePinned,
      closedByRule: !!r.closedByRule,
      ruleAvailable: r.closesWhen ? await ruleAvailable(r.closesWhen) : true,
      mine,
      canWork: manager || mine,
    }
  }))
}
