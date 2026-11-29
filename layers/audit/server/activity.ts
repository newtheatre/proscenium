// What the audit screens show of a unit record (U10): who, what it meant (its audit entries, each
// record by title) and which tables it wrote. Entries hold ids and codes, never a person's words.
import { and, sql, type SQL } from 'drizzle-orm'
import { all, readListQuery, searchWords, usePoint } from '#kit'
import { accountLabel, auditUnits, type RecordResolver } from '#modules/core'
import type { Activity, FieldChange } from '../shared/activity'
import source from './lists/activity'

type Query = Record<string, string | string[] | undefined>

/** Each word must appear in the source (a route or a job's name) or the ability. */
function matching(words: string[]): SQL | undefined {
  if (!words.length) return undefined
  const like = (w: string) => `%${w.replace(/[\\%_]/g, c => `\\${c}`)}%`
  return and(...words.map(w => sql`(lower(coalesce(${auditUnits.source}, '')) LIKE ${like(w)} ESCAPE '\\' OR lower(coalesce(${auditUnits.ability}, '')) LIKE ${like(w)} ESCAPE '\\')`))
}

// The search is this file's own, and the export's format and whole-list reading are not the list's.
const NOT_THE_LISTS = new Set(['q', 'format', 'page', 'size'])

/** The list's address read into a condition on the unit records, search included; `whole` reads every page, for the export. */
export async function readActivity(query: Query, options: { whole?: boolean } = {}) {
  const typed = ((Array.isArray(query.q) ? query.q[0] : query.q) ?? '').trim()
  const kept = Object.entries(query).filter(([key]) => !NOT_THE_LISTS.has(key) || (!options.whole && (key === 'page' || key === 'size')))
  const read = await readListQuery(Object.fromEntries(kept), source)
  const { words, ignoredWords, searchTooShort } = searchWords(typed)
  return { read, where: and(read.where(), typed && !searchTooShort ? matching(words) : undefined), ignoredWords, searchTooShort }
}

export interface UnitRow {
  id: string
  at: number
  actorAccountId: string | null
  actorKind: string
  sourceKind: string
  source: string | null
  moduleId: string | null
  ability: string | null
  allowedBy: string | null
  writes: string
  originUnitId: string | null
}

interface EntryRow { unit_id: string | null, action: string, record_type: string | null, record_id: string | null, detail: string | null, changes: string | null }

/** Titles and addresses for the records the entries name, one lookup for each distinct record. */
export async function recordTitles(entries: readonly Pick<EntryRow, 'record_type' | 'record_id'>[]): Promise<Map<string, { title: string, to?: string }>> {
  const resolvers = new Map((await usePoint<RecordResolver>('core.record-resolver')).map(r => [r.id, r.value]))
  const titles = new Map<string, { title: string, to?: string }>()
  for (const e of entries) {
    const key = `${e.record_type}:${e.record_id}`
    if (!e.record_type || !e.record_id || titles.has(key)) continue
    const found = await resolvers.get(e.record_type)?.resolve(e.record_id)
    if (found) titles.set(key, { title: found.title, to: found.to })
  }
  return titles
}

/** The screens' view of some unit records, in the order given. `details` keeps each entry's detail. */
export async function describeUnits(units: readonly UnitRow[], options: { details?: boolean } = {}): Promise<Activity[]> {
  if (!units.length) return []
  const entries = await all<EntryRow>(
    'SELECT unit_id, action, record_type, record_id, detail, changes FROM core_audit WHERE unit_id IN (SELECT value FROM json_each(?)) ORDER BY at, id',
    JSON.stringify(units.map(u => u.id)))
  const titles = await recordTitles(entries)
  const names = new Map<string, string>()
  for (const id of new Set(units.flatMap(u => u.actorAccountId ?? []))) names.set(id, await accountLabel(id))
  return units.map(u => ({
    id: u.id,
    at: u.at,
    who: u.actorAccountId ? { id: u.actorAccountId, name: names.get(u.actorAccountId)! } : null,
    actorKind: u.actorKind,
    sourceKind: u.sourceKind,
    source: u.source,
    moduleId: u.moduleId,
    ability: u.ability,
    allowedBy: u.allowedBy,
    writes: Object.entries(JSON.parse(u.writes) as Record<string, string>).map(([table, verbs]) => ({ table, verbs })),
    entries: entries.filter(e => e.unit_id === u.id).map(e => ({
      action: e.action,
      recordType: e.record_type,
      recordId: e.record_id,
      ...titles.get(`${e.record_type}:${e.record_id}`),
      ...(options.details && e.detail ? { detail: JSON.parse(e.detail) as Record<string, unknown> } : {}),
      ...(options.details && e.changes ? { changes: JSON.parse(e.changes) as FieldChange[] } : {}),
    })),
    originId: u.originUnitId,
  }))
}
