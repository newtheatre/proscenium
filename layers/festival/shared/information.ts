// FE-26: what a festival act sees of the festival with its engagement.
export interface EngagementInformation {
  name: string
  slug: string
  /** Whether the public timetable is out, so the page may link to it. */
  announced: boolean
  info: string | null
  map: { url: string, altText: string | null } | null
  days: { operatingDay: string, label: string | null }[]
  slots: { id: string, startsAt: number, endsAt: number, space: string, cancelled: boolean }[]
}
