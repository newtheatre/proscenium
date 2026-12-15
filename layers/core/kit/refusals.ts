// A refused attempt (docs/specs/audit): a signed-in person asked for something their abilities did
// not allow. Nothing commits, so the kit writes the unit record and its entry itself.
import type { Actor, KitContext } from './context'
import { newId } from './ids'
import { nowMs } from './clock'
import { log } from './log'

// A record id comes from the address, which anyone can type: keep it only when it looks like an id.
const AN_ID = /^[a-z0-9][a-z0-9_.-]{0,79}$/i

export interface RefusedAttempt { ability: string, record?: { type: string, id: string }, code: string }

export async function recordRefusal(context: KitContext, actor: Actor, attempt: RefusedAttempt): Promise<void> {
  if (!actor.accountId) return
  const unitId = newId('unt')
  const at = nowMs()
  const ability = attempt.ability === 'signed-in' ? null : attempt.ability
  const module = ability?.split('.')[0] ?? context.module ?? null
  const source = context.source ?? { kind: 'kit' }
  const kind = actor.kind === 'anonymous' ? 'person' : actor.kind
  try {
    await context.env.DB.batch([
      context.env.DB.prepare('INSERT INTO core_audit_units (id, at, actor_account_id, actor_kind, source_kind, source, module_id, ability, allowed_by, writes, origin_unit_id, request_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)') // outside-unit: a refusal commits no unit, so the kit records it
        .bind(unitId, at, actor.accountId, kind, source.kind, source.name ?? null, module, ability, 'refused', '{}', context.originUnitId ?? null, context.requestId),
      context.env.DB.prepare('INSERT INTO core_audit (id, at, actor_account_id, actor_name, actor_kind, action, ability, allowed_by, module_id, record_type, record_id, detail, request_id, unit_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)') // outside-unit: as above
        .bind(newId('aud'), at, actor.accountId, actor.name ?? null, kind, 'refuse', ability, 'refused', module, ...(attempt.record && AN_ID.test(attempt.record.id) ? [attempt.record.type, attempt.record.id] : [null, null]), JSON.stringify({ code: attempt.code }), context.requestId, unitId),
    ])
  }
  catch (error) {
    log.error('core.audit.refusal-not-recorded', { error: String(error), ability: attempt.ability })
  }
}
