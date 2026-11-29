// A change as the audit screens receive it: the unit record (U10) with its audit entries, each
// record named by its title where its module resolves one.
export interface ActivityEntry { action: string, recordType: string | null, recordId: string | null, title?: string, to?: string, detail?: Record<string, unknown> }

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
