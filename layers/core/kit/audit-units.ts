// The unit record (U10): one row in core_audit_units for every unit of work that writes a tracked
// table, added by the kit at commit, so no change can reach the database without a trace.
import type { Statement } from './database'
import type { KitContext } from './context'
import { useRegistry } from './registry'

export type WriteVerb = 'i' | 'u' | 'd'

const WRITE = /\b(INSERT(?:\s+OR\s+[A-Z]+)?\s+INTO|REPLACE\s+INTO|UPDATE(?:\s+OR\s+[A-Z]+)?|DELETE\s+FROM)\s+["`[]?([A-Za-z0-9_]+)/i

/** The table a statement writes and how, or undefined for a read (a guard, a SELECT). */
export function writtenTable(sql: string): { table: string, verb: WriteVerb } | undefined {
  const match = WRITE.exec(sql.replace(/'(?:[^']|'')*'/g, "''"))
  if (!match) return undefined
  const keyword = match[1]!.toUpperCase()
  const verb: WriteVerb = keyword.startsWith('UPDATE') ? 'u' : keyword.startsWith('DELETE') ? 'd' : 'i'
  return { table: match[2]!, verb }
}

/** A table that is the kit's own bookkeeping says so with `audit: { housekeeping }`; every other table is tracked. */
export function isTracked(table: string): boolean {
  return !useRegistry().tables.get(table)?.meta.options.audit?.housekeeping
}

/** Each tracked table the statements write, with the verbs used on it in a fixed order ("iud"). */
export function trackedWrites(statements: readonly Statement[]): Record<string, string> | undefined {
  const writes = new Map<string, Set<WriteVerb>>()
  for (const statement of statements) {
    const written = writtenTable(statement.sql)
    if (!written || !isTracked(written.table)) continue
    let verbs = writes.get(written.table)
    if (!verbs) writes.set(written.table, verbs = new Set())
    verbs.add(written.verb)
  }
  if (!writes.size) return undefined
  const out: Record<string, string> = {}
  for (const table of [...writes.keys()].sort()) out[table] = (['i', 'u', 'd'] as const).filter(v => writes.get(table)!.has(v)).join('')
  return out
}

/** The INSERT for the unit record, or undefined when the unit writes no tracked table. */
export function unitRecord(unitId: string, at: number, context: KitContext, statements: readonly Statement[]): Statement | undefined {
  const writes = trackedWrites(statements)
  if (!writes) return undefined
  const actor = context.actor
  const source = context.source ?? { kind: 'kit' }
  return {
    sql: 'INSERT INTO core_audit_units (unit_id, at, actor_account_id, actor_kind, source_kind, source, module_id, ability, allowed_by, writes, origin_unit_id, request_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    params: [unitId, at, actor.accountId ?? null, actor.kind === 'anonymous' ? 'person' : actor.kind, source.kind, source.name ?? null, context.module ?? null, context.ability ?? null, context.allowedBy ?? null, JSON.stringify(writes), context.originUnitId ?? null, context.requestId],
  }
}
