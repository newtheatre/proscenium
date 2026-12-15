// Contract for programme-planning.entry-links (PP-43): where else a person deals with their accepted entry,
// such as Companies' engagement for a visiting act, linked from My entries.

export interface EntryLink { entryId: string, to: string, labelKey: string }

export interface EntryLinks {
  /** Links for those of the entries (by id) the person (an account id) may follow; none for the rest. Reads only. */
  linksFor: (entryIds: string[], accountId: string) => Promise<EntryLink[]>
}
