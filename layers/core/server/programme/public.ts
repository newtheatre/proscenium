// The programme as the public sees it (part 4, routes; C-38 and C-39). Only published and cancelled
// productions, only their scheduled, completed and (by choice) cancelled performances, only public
// fields, and credits through shownCredits. The public site's routes read through here, and so may
// any module with a public page of its own, such as Box office's booking pages, whether or not the
// public site is switched on. Whether past shows are public is the public site's setting, not this.
import { all, first, nowMs, theatreTimeZone, useSetting } from '#kit'
import { instantOfLocal, localDateOf } from '#kit/clock'
import { productionBySlug } from './service'
import { ageWording, guidanceFor, type GuidanceEffect, type GuidanceWarning } from './guidance'
import { shownCredits, shownPerformanceCredits, type ShownCredit } from './credits'
import { appearancesOf, lineUpsFor } from './line-ups'
import { collectionsFor, type CollectionChip } from './collections'
import { bookingActions, priceSummaries, type ShownBooking } from './booking'
import type { PriceSummary } from '../points/booking-action'
import { publicImages, type PublicImage } from './media'
import { cardCore, publicVenues, type PublicVenueSummary } from './public-places'
import { latecomersFor } from './latecomers'
import { latecomerRule, type LatecomerRule } from '../../shared/latecomers'
import { parseVideo, PLAYER_ORIGINS, watchUrl, type VideoHost, type VideoKind } from '../../shared/video'
import { playerHosts, videoShowing } from './performance-video'

export interface PublicTerm { id: string, slug: string, label: string }
export interface PublicNote { termId: string, label: string, detail: string | null }
/** A content warning as the page shows it. A null level is a row nobody has graded yet: no level word. */
export type PublicWarning = Pick<GuidanceWarning, 'termId' | 'label' | 'description' | 'heading' | 'level' | 'detail'>
export type PublicEffect = Pick<GuidanceEffect, 'termId' | 'label' | 'description' | 'icon' | 'detail'>

/** An act in a performance's line-up, as the public sees it: announced items only (LU3). */
export interface PublicLineUpItem {
  id: string
  name: string
  note: string | null
  startsAt: number | null
  minutes: number | null
  /** The act's own production, once it is published. */
  production: { slug: string, title: string } | null
}

export interface PublicPerformance {
  id: string
  /** A drop-in is worded as opening hours, "Open 10:00 to 17:00", never as a start (DI4). */
  shape: 'timed' | 'drop-in'
  startsAt: number
  doorsAt: number | null
  endsAt: number
  state: 'scheduled' | 'cancelled' | 'completed'
  label: string | null
  venue: { id: string, slug: string, name: string }
  space: { id: string, name: string }
  access: PublicNote[]
  /** Labels of the staging effects this performance does not use (C-55). */
  effectsOff: string[]
  /** When latecomers are let in at this performance: the show's rule, or not at all where "at the interval" meets a performance without one. */
  latecomers: LatecomerRule
  /** The booking button, or null where there is none (C-39: "where one exists"). */
  booking: ShownBooking | null
  lineUp: PublicLineUpItem[]
  /** Credits for this date only (LU4), each item's with its lineUpId. */
  credits: ShownCredit[]
  /** C-64, while VL2 shows it: the parsed video, and whether its host may play here (else only the watch link). */
  video: PublicVideo | null
}

/** `origin` is the player's, for the page's frame list (VL5). */
export interface PublicVideo { kind: VideoKind, host: VideoHost, videoId: string, watchUrl: string, playable: boolean, origin: string }

export interface PublicProduction {
  id: string
  slug: string
  title: string
  subtitle: string | null
  summary: string | null
  description: string | null
  category: PublicTerm | null
  season: { id: string, slug: string, name: string } | null
  companyName: string | null
  /** The age in words, as a recommendation or a rule; null where none is set. */
  ageGuidance: string | null
  ageMin: number | null
  ageRestricted: boolean
  /** Staging effects: always shown, never behind a control. */
  effects: PublicEffect[]
  effectsConfirmedNone: boolean
  /** Content warnings in their derived order, most serious first. */
  advisories: PublicWarning[]
  advisoriesConfirmedNone: boolean
  contentNote: string | null
  runningMinutes: number | null
  intervalCount: number
  /** When latecomers are usually let in to this show: its own rule or the theatre's. A performance with no interval may differ. */
  latecomers: LatecomerRule
  state: 'published' | 'cancelled'
  /** Worked out, not stored (part 3): cancelled, or its last performance not cancelled has ended. */
  past: boolean
  credits: ShownCredit[]
  /** The published collections it is part of, as chips linking to their pages (C-60). */
  collections: CollectionChip[]
  /** Other productions' line-ups it appears in (LU3): "Also appearing in". */
  appearances: { slug: string, title: string, startsAt: number }[]
  poster: PublicImage | null
  photos: PublicImage[]
  performances: PublicPerformance[]
  /** The venues its dates are at, in brief: for "Getting here" and a link to each venue's page. */
  venues: PublicVenueSummary[]
  /** What it is sold at, while it has dates to come; null where nothing prices it. */
  price: PriceSummary | null
  /** Free, with nothing to book: a date with no booking action says "just turn up". */
  freeTurnUp: boolean
}

export interface PublicProductionOptions {
  /** Keep cancelled performances that have not yet ended (public-site.listing.cancelled-visible). */
  cancelledVisible?: boolean
  /** Show members-only credits as well, for the members' side. */
  members?: boolean
  now?: number
}

const appearances = async (productionId: string) => (await appearancesOf(productionId)).map(({ slug, title, startsAt }) => ({ slug, title, startsAt }))

interface ProductionRow {
  id: string
  slug: string
  title: string
  subtitle: string | null
  summary: string | null
  description: string | null
  category_id: string | null
  category_slug: string | null
  category_label: string | null
  season_id: string | null
  season_slug: string | null
  season_name: string | null
  company_name: string | null
  age_min: number | null
  age_restricted: number
  effects_confirmed_none: number
  advisories_confirmed_none: number
  content_note: string | null
  running_minutes: number | null
  interval_count: number
  external_booking_url: string | null
  free_turn_up: number
  latecomers: string | null
  state: 'published' | 'cancelled'
}

interface PerformanceRow {
  id: string
  production_id: string
  shape: PublicPerformance['shape']
  starts_at: number
  doors_at: number | null
  ends_at: number
  state: PublicPerformance['state']
  label: string | null
  capacity: number | null
  external_booking_url: string | null
  venue_id: string
  venue_slug: string
  venue_name: string
  space_id: string
  space_name: string
  video_url: string | null
  video_kind: VideoKind | null
}

/** VL1 and VL2: the video a performance shows now, parsed again from what was stored. */
function shownVideo(r: PerformanceRow, now: number, hosts: VideoHost[]): PublicVideo | null {
  const parsed = r.video_url && videoShowing(r, now) ? parseVideo(r.video_url) : null
  return parsed && r.video_kind ? { kind: r.video_kind, ...parsed, watchUrl: watchUrl(parsed), playable: hosts.includes(parsed.host), origin: PLAYER_ORIGINS[parsed.host] } : null
}

const PRODUCTION = `SELECT p.id, p.slug, p.title, p.subtitle, p.summary, p.description,
    c.id AS category_id, c.slug AS category_slug, c.label AS category_label,
    s.id AS season_id, s.slug AS season_slug, s.name AS season_name,
    p.company_name, p.age_min, p.age_restricted, p.effects_confirmed_none, p.advisories_confirmed_none, p.content_note, p.running_minutes, p.interval_count,
    p.external_booking_url, p.free_turn_up, p.latecomers, p.state
  FROM core_productions p
  LEFT JOIN core_terms c ON c.id = p.category_term_id
  LEFT JOIN core_seasons s ON s.id = p.season_id AND s.state IN ('published', 'archived')
  WHERE p.state IN ('published', 'cancelled')`

/**
 * One production by its address. An old slug answers `{ moved }` with the current one, for a
 * redirect; a production the public may not see answers null, as one that never existed would.
 */
export async function publicProduction(slug: string, options: PublicProductionOptions = {}): Promise<PublicProduction | { moved: string } | null> {
  const found = await productionBySlug(slug)
  if (!found) return null
  const row = await first<ProductionRow>(`${PRODUCTION} AND p.id = ?`, found.id)
  if (!row) return null
  if (found.moved) return { moved: found.slug }
  const now = options.now ?? nowMs()
  const performances = await publicPerformances([row], now, options.cancelledVisible ?? true, options.members ?? false)
  const guidance = (await guidanceFor(row.id))!
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle,
    summary: row.summary,
    description: row.description,
    category: row.category_id ? { id: row.category_id, slug: row.category_slug!, label: row.category_label! } : null,
    season: row.season_id ? { id: row.season_id, slug: row.season_slug!, name: row.season_name! } : null,
    companyName: row.company_name,
    ageGuidance: ageWording(row.age_min, !!row.age_restricted),
    ageMin: row.age_min,
    ageRestricted: !!row.age_restricted,
    effects: guidance.effects,
    effectsConfirmedNone: !!row.effects_confirmed_none,
    advisories: guidance.warnings.map(({ termId, label, description, heading, level, detail }) => ({ termId, label, description, heading, level, detail })),
    advisoriesConfirmedNone: !!row.advisories_confirmed_none,
    contentNote: row.content_note,
    runningMinutes: row.running_minutes,
    intervalCount: row.interval_count,
    freeTurnUp: !!row.free_turn_up,
    latecomers: latecomerRule(row.latecomers, await useSetting('core.visiting.latecomers') as string, row.interval_count),
    state: row.state,
    past: isPast(row.state, performances, now),
    credits: await shownCredits(row.id, options.members ?? false),
    appearances: await appearances(row.id),
    collections: (await collectionsFor([row.id], { publishedOnly: true })).get(row.id) ?? [],
    ...(await publicImages([row.id])).get(row.id)!,
    performances,
    venues: await publicVenues([...new Set(performances.map(p => p.venue.id))]),
    price: isPast(row.state, performances, now) ? null : (await priceSummaries([row.id]))[row.id] ?? null,
  }
}

export interface PublicListing {
  id: string
  slug: string
  title: string
  subtitle: string | null
  summary: string | null
  category: PublicTerm | null
  /** The age in words, and whether the show uses staging effects: the compact form of its guidance, for cards. */
  age: string | null
  hasEffects: boolean
  /** Whether it carries content warnings: a neutral chip on a card, never the warnings themselves. */
  hasWarnings: boolean
  /** The next scheduled performance to start, or the one running now. */
  nextStartsAt: number
  /** The last scheduled performance's start: a listing's date range ends here, so a late show is one day. */
  lastStartsAt: number
  /** The last scheduled performance's end. */
  lastEndsAt: number
  venues: string[]
  poster: PublicImage | null
  /** What it is sold at, from Box office, or null where nothing prices it. */
  price: PriceSummary | null
}

export interface WhatsOnOptions {
  /** A category term's slug. */
  category?: string
  /** A published or archived season's slug. */
  season?: string
  /** A published or archived collection's slug. */
  collection?: string
  /** A venue's slug: only dates there count. */
  venue?: string
  /** YYYY-MM in the theatre's time zone: only dates starting that month count. */
  month?: string
  /** At most this many, soonest first. */
  limit?: number
  now?: number
}

export interface WhatsOnFilters {
  categories: PublicTerm[]
  seasons: { id: string, slug: string, name: string }[]
  /** Published collections, in their console order. */
  collections: { id: string, slug: string, name: string }[]
  venues: { id: string, slug: string, name: string }[]
  /** YYYY-MM, soonest first, in the theatre's time zone; empty until the time zone is set. */
  months: string[]
}

// A date that is still to come and on sale to the public's eye: scheduled, not yet over, on a
// published, listed production. Filters narrow the dates (venue, month) or the productions.
const UPCOMING = `FROM core_productions p
       JOIN core_performances f ON f.production_id = p.id AND f.state = 'scheduled' AND f.ends_at > ?
       JOIN core_venues v ON v.id = f.venue_id
       LEFT JOIN core_terms c ON c.id = p.category_term_id
       LEFT JOIN core_seasons s ON s.id = p.season_id AND s.state IN ('published', 'archived')
      WHERE p.state = 'published' AND p.listed = 1`

/**
 * What's on (C-38): published, listed productions with a scheduled performance still to come,
 * soonest first, narrowed by category, season, collection, venue or month (the screen's filters, and the
 * whats-on content component's). Unlisted productions keep their page but stay out of lists and feeds.
 */
export async function currentProductions(options: WhatsOnOptions = {}): Promise<PublicListing[]> {
  const now = options.now ?? nowMs()
  const conditions: [string, unknown[]][] = []
  if (options.category) conditions.push(['c.slug = ?', [options.category]])
  if (options.season) conditions.push(['s.slug = ?', [options.season]])
  if (options.collection) {
    conditions.push([`p.id IN (SELECT cp.production_id FROM core_collection_productions cp JOIN core_collections k ON k.id = cp.collection_id
      WHERE k.slug = ? AND k.state IN ('published', 'archived'))`, [options.collection]])
  }
  if (options.venue) conditions.push(['v.slug = ?', [options.venue]])
  if (options.month) {
    const zone = await theatreTimeZone()
    const [y, m] = options.month.split('-').map(Number) as [number, number]
    const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}` // not-policy: months in a year
    conditions.push(['f.starts_at >= ? AND f.starts_at < ?', [instantOfLocal(`${options.month}-01`, '00:00', zone), instantOfLocal(`${next}-01`, '00:00', zone)]])
  }
  const where = conditions.map(([c]) => c)
  const params = [now, ...conditions.flatMap(([, p]) => p)]
  const limit = options.limit ? ` LIMIT ${Math.max(1, Math.floor(options.limit))}` : ''
  const rows = await all<{ id: string, slug: string, title: string, subtitle: string | null, summary: string | null, category_id: string | null, category_slug: string | null, category_label: string | null, next_starts_at: number, last_ends_at: number, venues: string, age_min: number | null, age_restricted: number, has_effects: number, has_warnings: number, last_starts_at: number }>(
    `SELECT p.id, p.slug, p.title, p.subtitle, p.summary, c.id AS category_id, c.slug AS category_slug, c.label AS category_label,
        p.age_min, p.age_restricted, EXISTS (SELECT 1 FROM core_production_effects e WHERE e.production_id = p.id) AS has_effects,
        EXISTS (SELECT 1 FROM core_production_advisories a WHERE a.production_id = p.id) AS has_warnings,
        min(f.starts_at) AS next_starts_at, max(f.starts_at) AS last_starts_at, max(f.ends_at) AS last_ends_at,
        json_group_array(DISTINCT v.name) AS venues
       ${UPCOMING}${where.map(w => ` AND ${w}`).join('')}
      GROUP BY p.id
      ORDER BY next_starts_at, p.id${limit}`,
    ...params,
  )
  const [images, prices] = await Promise.all([publicImages(rows.map(r => r.id)), priceSummaries(rows.map(r => r.id))])
  return rows.map(r => ({
    ...cardCore(r),
    age: ageWording(r.age_min, !!r.age_restricted),
    hasEffects: !!r.has_effects,
    hasWarnings: !!r.has_warnings,
    nextStartsAt: r.next_starts_at,
    lastStartsAt: r.last_starts_at,
    lastEndsAt: r.last_ends_at,
    venues: (JSON.parse(r.venues) as string[]).sort(),
    poster: images.get(r.id)!.poster,
    price: prices[r.id] ?? null,
  }))
}

/** The choices what's on can be narrowed by: only those that something on now has. */
export async function whatsOnFilters(options: { now?: number } = {}): Promise<WhatsOnFilters> {
  const now = options.now ?? nowMs()
  const rows = await all<{ category_id: string | null, category_slug: string | null, category_label: string | null, category_sort: number | null, season_id: string | null, season_slug: string | null, season_name: string | null, season_starts: string | null, venue_id: string, venue_slug: string, venue_name: string, starts_at: number }>(
    `SELECT c.id AS category_id, c.slug AS category_slug, c.label AS category_label, c.sort AS category_sort,
        s.id AS season_id, s.slug AS season_slug, s.name AS season_name, s.starts_on AS season_starts,
        v.id AS venue_id, v.slug AS venue_slug, v.name AS venue_name, f.starts_at
       ${UPCOMING}`,
    now,
  )
  // Only published collections are offered; an archived one still narrows a link already made.
  const collections = await all<{ id: string, slug: string, name: string }>(
    `SELECT k.id, k.slug, k.name FROM core_collections k
      WHERE k.state = 'published' AND EXISTS (SELECT 1 FROM core_collection_productions cp WHERE cp.collection_id = k.id
        AND cp.production_id IN (SELECT p.id ${UPCOMING}))
      ORDER BY k.sort, lower(k.name)`,
    now,
  )
  const zone = await useSetting('core.locale.time-zone') as string | null
  const categories = new Map<string, PublicTerm & { sort: number }>()
  const seasons = new Map<string, { id: string, slug: string, name: string, startsOn: string }>()
  const venues = new Map<string, { id: string, slug: string, name: string }>()
  const months = new Set<string>()
  for (const r of rows) {
    if (r.category_id) categories.set(r.category_id, { id: r.category_id, slug: r.category_slug!, label: r.category_label!, sort: r.category_sort ?? 0 })
    if (r.season_id) seasons.set(r.season_id, { id: r.season_id, slug: r.season_slug!, name: r.season_name!, startsOn: r.season_starts ?? '' })
    venues.set(r.venue_id, { id: r.venue_id, slug: r.venue_slug, name: r.venue_name })
    if (zone) months.add(localDateOf(Math.max(r.starts_at, now), zone).slice(0, 7)) // not-policy: YYYY-MM of YYYY-MM-DD
  }
  return {
    categories: [...categories.values()].sort((a, b) => a.sort - b.sort || a.label.localeCompare(b.label)).map(({ sort: _, ...c }) => c),
    seasons: [...seasons.values()].sort((a, b) => a.startsOn.localeCompare(b.startsOn)).map(({ startsOn: _, ...s }) => s),
    collections,
    venues: [...venues.values()].sort((a, b) => a.name.localeCompare(b.name)),
    months: [...months].sort(),
  }
}

async function publicPerformances(productions: ProductionRow[], now: number, cancelledVisible: boolean, members = false): Promise<PublicPerformance[]> {
  const byId = new Map(productions.map(p => [p.id, p]))
  // Drafts are never public. A cancelled performance shows only until it would have ended, and only by choice.
  const rows = await all<PerformanceRow>(
    `SELECT f.id, f.production_id, f.shape, f.starts_at, f.doors_at, f.ends_at, f.state, f.label, f.capacity, f.external_booking_url, f.video_url, f.video_kind,
        v.id AS venue_id, v.slug AS venue_slug, v.name AS venue_name, s.id AS space_id, s.name AS space_name
       FROM core_performances f JOIN core_venues v ON v.id = f.venue_id JOIN core_spaces s ON s.id = f.space_id
      WHERE f.production_id IN (SELECT value FROM json_each(?))
        AND (f.state IN ('scheduled', 'completed') OR (f.state = 'cancelled' AND ? AND f.ends_at > ?))
      ORDER BY f.starts_at, f.id`,
    JSON.stringify([...byId.keys()]), cancelledVisible ? 1 : 0, now,
  )
  const access = new Map<string, PublicNote[]>()
  if (rows.length) {
    for (const a of await all<{ performance_id: string, term_id: string, label: string, detail: string | null }>(
      `SELECT a.performance_id, a.term_id, t.label, a.detail FROM core_performance_access a JOIN core_terms t ON t.id = a.term_id
        WHERE a.performance_id IN (SELECT value FROM json_each(?)) ORDER BY t.sort, t.id`,
      JSON.stringify(rows.map(r => r.id)),
    )) access.set(a.performance_id, [...(access.get(a.performance_id) ?? []), { termId: a.term_id, label: a.label, detail: a.detail }])
  }
  const effectsOff = new Map<string, string[]>()
  if (rows.length) {
    for (const e of await all<{ performance_id: string, label: string }>(
      `SELECT x.performance_id, s.label FROM core_performance_effect_exceptions x JOIN core_terms t ON t.id = x.term_id JOIN core_terms s ON s.id = coalesce(t.merged_into_id, t.id)
        WHERE x.performance_id IN (SELECT value FROM json_each(?)) ORDER BY s.sort, lower(s.label)`,
      JSON.stringify(rows.map(r => r.id)),
    )) effectsOff.set(e.performance_id, [...(effectsOff.get(e.performance_id) ?? []), e.label])
  }
  const latecomers = await latecomersFor(rows.map(r => r.id))
  const hosts = rows.some(r => r.video_url) ? await playerHosts() : []
  const [lineUps, credits] = await Promise.all([lineUpsFor(rows.map(r => r.id), { publicOnly: true }), shownPerformanceCredits(rows.map(r => r.id), members)])
  // A cancelled production books nothing; otherwise only a scheduled performance not yet over.
  const bookable = rows.filter(r => r.state === 'scheduled' && r.ends_at > now && byId.get(r.production_id)!.state === 'published')
  const booking = await bookingActions(bookable.map(r => ({
    id: r.id,
    productionId: r.production_id,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    capacity: r.capacity,
    externalBookingUrl: r.external_booking_url,
    productionBookingUrl: byId.get(r.production_id)!.external_booking_url,
  })))
  return rows.map(r => ({
    id: r.id,
    shape: r.shape,
    startsAt: r.starts_at,
    doorsAt: r.doors_at,
    endsAt: r.ends_at,
    state: r.state,
    label: r.label,
    venue: { id: r.venue_id, slug: r.venue_slug, name: r.venue_name },
    space: { id: r.space_id, name: r.space_name },
    access: access.get(r.id) ?? [],
    effectsOff: effectsOff.get(r.id) ?? [],
    latecomers: latecomers.get(r.id)!,
    booking: booking[r.id] ?? null,
    lineUp: (lineUps.get(r.id) ?? []).map(i => ({ id: i.id, name: i.name, note: i.note, startsAt: i.startsAt, minutes: i.minutes, production: i.production && { slug: i.production.slug, title: i.production.title } })),
    credits: credits.get(r.id) ?? [],
    video: shownVideo(r, now, hosts),
  }))
}

function isPast(state: PublicProduction['state'], performances: PublicPerformance[], now: number): boolean {
  if (state === 'cancelled') return true
  const ends = performances.filter(p => p.state !== 'cancelled').map(p => p.endsAt)
  return ends.length > 0 && Math.max(...ends) <= now
}
