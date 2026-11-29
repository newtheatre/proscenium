// The festival site (TT-10 to TT-13): the shape setting's choices and what its public pages read.
import type { TimetableEntry } from './timetable'

export const SITE_SHAPES = ['theatre', 'festival'] as const
export type SiteShape = typeof SITE_SHAPES[number]

/** A festival as the site names it: its address, name and first and last days. */
export interface SiteFestival { slug: string, name: string, firstDay: string, lastDay: string }

/** TT-10: the site's shape and its current festival, if there is one. */
export interface CurrentFestival { shape: SiteShape, festival: SiteFestival | null }

/** P12: a venue's events in the current festival, by day. */
export interface VenueEvents { festival: SiteFestival | null, days: { day: string, entries: TimetableEntry[] }[] }
