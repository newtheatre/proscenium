// Rule W11 (PP-16): a soft warning weighed and acknowledged, with an optional note, or the
// acknowledgement withdrawn. Rows are appended; the latest for a key stands until the key changes.
import { z } from 'zod'
import { newId, nowMs, refuse } from '#kit'
import type { Actor, UnitView } from '#kit'
import { canAcknowledge, WARNING_KINDS } from '../shared/warnings'
import type { WarningKind } from '../shared/warnings'
import type { Plan } from './plans'

export const acknowledgeInput = z.object({
  key: z.string().min(1).max(120), // not-policy: the column's bounds
  note: z.string().trim().max(300).nullish(), // not-policy: the column's bounds
  withdraw: z.boolean().default(false),
})

export function acknowledge(unit: UnitView, plan: Plan, input: z.infer<typeof acknowledgeInput>, actor: Actor): string {
  const kind = input.key.slice(0, input.key.indexOf(':')) as WarningKind
  if (!WARNING_KINDS.includes(kind) || !canAcknowledge(kind))
    refuse('programme-planning.warning.hard', 'This warning cannot be acknowledged.', { status: 422, remedy: 'A hard clash stops publishing until it is moved; a note asks for nothing.' })
  if (plan.state === 'closed') refuse('programme-planning.plan.closed', 'This plan is closed.', { status: 409 })
  const id = newId('ppck')
  unit.add({
    sql: 'INSERT INTO programme_planning_acknowledgements (id, plan_id, warning_key, withdrawn, note, "by", created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
    params: [id, plan.id, input.key, input.withdraw ? 1 : 0, input.withdraw ? null : input.note || null, actor.accountId!, nowMs()],
  })
  unit.audit({ action: 'update', record: ['programme-planning.plan', plan.id], detail: { acknowledgement: id, kind, withdrawn: input.withdraw } })
  return id
}
