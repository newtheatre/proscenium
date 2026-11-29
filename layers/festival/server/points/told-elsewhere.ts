// Contract for festival.told-elsewhere (spec part 4): the planners a module already tells of a change
// to a performance, so Festival does not tell them twice (PL-5). Box office answers for ticket holders.

export interface ToldElsewhere {
  /** Of the accounts given, at most 90 at a time, those this module tells itself. Reads only. */
  accountsAlreadyTold: (performanceId: string, accountIds: readonly string[]) => Promise<string[]>
}
