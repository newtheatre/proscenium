// Contract for public-site.venue-mark (C-69): a module's short mark on venues in the venues index,
// such as "In the summer festival". Public words only; a contributor that fails marks nothing.
export interface VenueMark {
  /** A translation key, with the values it names. */
  key: string
  params?: Record<string, string>
}

export interface VenueMarks {
  /** The marks for those of these venues it has one for. */
  marks: (venueIds: string[]) => Promise<Record<string, VenueMark>>
}
