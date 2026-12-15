// What an update changed, for the audit trail (docs/specs/audit): every field whose value
// moved, with the values themselves only for internal columns, so a personal value is never kept.
import { tableMeta } from './db'

export interface FieldChange { field: string, from?: unknown, to?: unknown }

/** A row before and after an update, keyed by field or by SQL column; only what `after` names is compared. */
export interface ChangeInput { table: unknown, before: object, after: object }

const LONGEST_VALUE = 200 // not-policy: a value longer than this is a document, not a code, so only its field is kept
const NOISE = new Set(['updatedAt'])

const plain = (value: unknown): unknown => (value instanceof Date ? value.getTime() : value ?? null)
const same = (a: unknown, b: unknown) => JSON.stringify(plain(a)) === JSON.stringify(plain(b))
const keepable = (value: unknown) => {
  const v = plain(value)
  if (v === null || typeof v === 'number' || typeof v === 'boolean') return true
  return typeof v === 'string' && v.length <= LONGEST_VALUE
}

export function fieldChanges(change: ChangeInput): FieldChange[] {
  const meta = tableMeta(change.table)
  if (!meta) throw new Error('unit.audit({ change }) needs a table declared with defineTable')
  const out: FieldChange[] = []
  const bySql = new Map(Object.entries(meta.columns).map(([field, c]) => [c.sql, field]))
  const before = change.before as Record<string, unknown>
  for (const [key, to] of Object.entries(change.after)) {
    const field = meta.columns[key] ? key : bySql.get(key)
    if (!field || NOISE.has(field)) continue
    const column = meta.columns[field]!
    const from = field in before ? before[field] : before[column.sql]
    if (same(from, to)) continue
    const showsValue = column.meta.class === 'internal' && !column.meta.encrypted && keepable(from) && keepable(to)
    out.push(showsValue ? { field, from: plain(from), to: plain(to) } : { field })
  }
  return out
}
