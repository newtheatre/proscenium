// Contract for productions.schedule-entry (part 4, PD-06): a dated thing on a production's schedule,
// read for theatre-local dates `from` to `to` inclusive. A source with nothing answers [].
export interface ScheduleItem {
  at: number
  endsAt?: number
  title: string
  kind: string
  /** Where the entry opens, a site path. */
  to?: string
}

export interface ScheduleSource {
  /** A translation key naming the source, shown when it cannot be read. */
  label: string
  /** Who may see this source's entries, checked on the production. */
  ability: string
  read: (productionId: string, from: string, to: string) => Promise<ScheduleItem[]>
}
