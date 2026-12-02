// The production page's answer from /api/public-site/productions/<slug>, shared by its parts.
export interface ShowPageImage { url: string, alt: string, width: number | null, height: number | null }
export interface ShowPageNote { termId: string, label: string, detail: string | null }
export interface ShowPageBooking { state: 'available' | 'limited' | 'sold-out' | 'not-yet' | 'closed', link?: string, seatsLeft?: number, sellingFast?: true, opensAt?: number, waitingList?: string, label?: string, external?: true }
export interface ShowPagePerformance {
  id: string
  /** Absent from an answer cached before drop-in performances were added. */
  shape?: 'timed' | 'drop-in'
  startsAt: number
  doorsAt: number | null
  endsAt: number
  state: 'scheduled' | 'cancelled' | 'completed'
  label: string | null
  venue: { id: string, slug: string, name: string }
  space: { id: string, name: string }
  access: ShowPageNote[]
  effectsOff: string[]
  /** Absent from an answer cached before latecomers were added. */
  latecomers?: string
  booking: ShowPageBooking | null
  /** Absent from an answer cached before line-ups were added. */
  lineUp?: { id: string, name: string, note: string | null, startsAt: number | null, production: { slug: string, title: string } | null }[]
  /** Credits for this date only; an act's carry its lineUpId. */
  credits?: { id: string, creditedName: string, role: string, lineUpId?: string | null }[]
  /** C-64, while it shows (VL2). Absent from an answer cached before video was added. */
  video?: { kind: 'live' | 'recording', host: 'youtube' | 'vimeo' | 'stream', videoId: string, watchUrl: string, playable: boolean, origin: string } | null
}
export interface ShowPageVenue {
  id: string
  slug: string
  name: string
  address: { lines: string[], locality: string | null, postcode: string | null, country: string | null }
  access: { termId: string, label: string, icon: string | null, note: string | null }[]
}
export interface ShowPage {
  id: string
  slug: string
  title: string
  subtitle: string | null
  summary: string | null
  description: string | null
  category: { label: string } | null
  season: { slug: string, name: string } | null
  companyName: string | null
  ageGuidance: string | null
  ageRestricted: boolean
  effects: { termId: string, label: string, description: string | null, icon: string | null, detail: string | null }[]
  effectsConfirmedNone: boolean
  advisories: { termId: string, label: string, heading: string | null, level: 'mentioned' | 'discussed' | 'depicted' | null, detail: string | null }[]
  advisoriesConfirmedNone: boolean
  contentNote: string | null
  runningMinutes: number | null
  intervalCount: number
  /** When latecomers are let in to this show; a date with no interval may differ. Absent from an older cached answer. */
  latecomers?: string
  state: 'published' | 'cancelled'
  past: boolean
  credits: { id: string, creditedName: string, role: string, section: string }[]
  /** The published collections it belongs to. Absent from an older cached answer. */
  collections?: { id: string, slug: string, name: string, colour: string }[]
  /** Other shows' line-ups this one appears in. Absent from an older cached answer. */
  appearances?: { slug: string, title: string, startsAt: number }[]
  poster: ShowPageImage | null
  photos: ShowPageImage[]
  performances: ShowPagePerformance[]
  /** Absent from an answer cached before venues were added. */
  venues?: ShowPageVenue[]
  price: PriceSummaryView | null
  /** Free, with nothing to book. Absent from an older cached answer. */
  freeTurnUp?: boolean
  /** A season's own words (C-67); absent from an answer cached before they were added. */
  wording?: Record<string, string> | null
  /** Other modules' parts of the page (C-69, C-75) and the base it lives at while one moves it (C-73). */
  sections?: { id: string, component: string }[]
  lines?: { text: string, placement: 'under-title' | 'credits' | 'footer' }[]
  base?: string | null
}
