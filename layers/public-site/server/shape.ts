// What other modules add to the public site (C-69, C-71 to C-73): sections on production and venue
// pages, and the site's front page, menu and production address while a condition holds. A
// contributor that fails is logged and treated as not applying, so the theatre's own site always shows.
import { log, usePoint } from '#kit'
import type { PageSection } from './points/page-section'
import type { VenueMark, VenueMarks } from './points/venue-mark'
import type { FrontPage, MenuEntry, ProductionAddress, SiteMenu } from './points/site-shape'

export interface ShownSection { id: string, component: string }
export interface SiteShape {
  frontPage: string | null
  menu: MenuEntry[]
  footer: MenuEntry[]
  /** The prefix production pages live at while a contributor moves them; null keeps /whats-on and /shows. */
  productionBase: string | null
}

function failed(contributor: string, error: unknown): void {
  log.warn('public-site.contributor-failed', { contributor, error: error instanceof Error ? error.message : String(error) })
}

async function holds(contributor: string, test: () => Promise<boolean>): Promise<boolean> {
  try {
    return await test()
  }
  catch (error) {
    failed(contributor, error)
    return false
  }
}

/** The sections a production's or a venue's page draws, in order. */
export async function sectionsFor(point: 'public-site.production-section' | 'public-site.venue-section', id: string): Promise<ShownSection[]> {
  const shown: ShownSection[] = []
  for (const s of await usePoint<PageSection>(point)) {
    if (await holds(s.id, () => s.value.appliesTo(id))) shown.push({ id: s.id, component: s.value.component })
  }
  return shown
}

/** Each venue's marks from every contributor, in manifest order; a contributor that fails marks nothing. */
export async function venueMarks(venueIds: string[]): Promise<Map<string, VenueMark[]>> {
  const out = new Map(venueIds.map(id => [id, [] as VenueMark[]]))
  if (!venueIds.length) return out
  for (const c of await usePoint<VenueMarks>('public-site.venue-mark')) {
    const found = await c.value.marks(venueIds).catch((error: unknown) => {
      failed(c.id, error)
      return {} as Record<string, VenueMark>
    })
    for (const [id, mark] of Object.entries(found)) out.get(id)?.push(mark)
  }
  return out
}

/** Every contributor of a point that applies now, in manifest order. */
export async function applying<T extends { appliesWhen: () => Promise<boolean> }>(point: string): Promise<{ id: string, module: string, value: T }[]> {
  const found = []
  for (const c of await usePoint<T>(point)) {
    if (await holds(c.id, () => c.value.appliesWhen())) found.push(c)
  }
  return found
}

async function entries(menus: { id: string, value: SiteMenu }[], which: 'entries' | 'footer'): Promise<MenuEntry[]> {
  const out: MenuEntry[] = []
  for (const m of menus) {
    try {
      out.push(...(await m.value[which]()).map(e => ({ ...e, order: e.order ?? 0 })))
    }
    catch (error) {
      failed(m.id, error)
    }
  }
  return out.sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
}

export async function siteShape(): Promise<SiteShape> {
  const [front, menus, base] = await Promise.all([applying<FrontPage>('public-site.front-page'), applying<SiteMenu>('public-site.menu'), productionBase()])
  return { frontPage: front[0]?.value.component ?? null, menu: await entries(menus, 'entries'), footer: await entries(menus, 'footer'), productionBase: base }
}

/** The prefix production pages live at while a module moves them (C-73), or null for /whats-on and /shows. */
export async function productionBase(): Promise<string | null> {
  const [first] = await applying<ProductionAddress>('public-site.production-address')
  return first?.value.base.replace(/^\/+|\/+$/g, '') || null
}
