// A change as the audit screens receive it: the unit record (U10) with its audit entries, each
// record named by its title where its module resolves one.
/** A field an entry changed; `from` and `to` only for internal values, never a personal one. */
export interface FieldChange { field: string, from?: unknown, to?: unknown }

export interface ActivityEntry { action: string, recordType: string | null, recordId: string | null, title?: string, to?: string, detail?: Record<string, unknown>, changes?: FieldChange[] }

/** One entry on a person's Activity tab: something they did, or something done to their records. */
export interface PersonEntry extends ActivityEntry { at: number, who: string | null, actorKind: string, ability: string | null, unitId: string | null, theirs: boolean }

export interface Activity {
  id: string
  at: number
  who: { id: string, name: string } | null
  actorKind: string
  sourceKind: string
  source: string | null
  moduleId: string | null
  ability: string | null
  allowedBy: string | null
  writes: { table: string, verbs: string }[]
  entries: ActivityEntry[]
  originId: string | null
}
