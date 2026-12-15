// The public site (core domain specification, parts 4 and 6): the public pages, feeds and content
// components. It owns no tables: it reads the programme through the core's public services. With it
// switched off, its routes answer "not found" and the core-owned prefixes /whats-on and /shows stay
// reserved (R-07). This file grows with the build; it declares only what the code so far uses.
import { ability, defineAbilities, defineModule, defineSettings, point, setting } from '#kit'

const change = 'public-site.site.configure'

export default defineModule({
  id: 'public-site',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',

  settings: defineSettings('public-site', {
    // Off makes every past production answer "not found" (C-47). Current shows are unaffected.
    'archive.public': setting.boolean({ default: true, change, audience: 'public', onChange: 'confirm' }),
    // The archive's first day: setup sets it to the day it ran, so a new site's archive starts empty
    // rather than with whatever was imported; unset shows everything.
    'archive.from': setting.date({ unset: true, change, audience: 'public', replaces: 'public-site.archive.from-year' }),
    // Keep a cancelled performance listed, marked as cancelled, until its date passes.
    'listing.cancelled-visible': setting.boolean({ default: true, change, audience: 'public' }),
    // Search engines are asked to stay away (every page noindex, robots.txt disallowing everything)
    // until the theatre says its site is ready, on the site-readiness screen (C-42).
    'search.hidden': setting.boolean({ default: true, change, audience: 'public', onChange: 'confirm' }),
  }),
  settingGroups: {
    archive: { place: 'admin' },
    listing: { place: 'admin' },
    search: { screen: '/admin/site-readiness' },
  },

  points: {
    // A module's own block on a production's or a venue's public page (C-69).
    'public-site.production-section': point({ kind: 'code', contract: 'page-section' }),
    'public-site.venue-section': point({ kind: 'code', contract: 'page-section' }),
    // A module's mark on venues in the venues index, such as being in the current festival.
    'public-site.venue-mark': point({ kind: 'code', contract: 'venue-mark' }),
    // The site's shape while a condition holds, as a festival's site (C-71 to C-73). The first to apply wins.
    'public-site.front-page': point({ kind: 'code', contract: 'site-shape' }),
    'public-site.menu': point({ kind: 'code', contract: 'site-shape' }),
    'public-site.production-address': point({ kind: 'code', contract: 'site-shape' }),
  },

  contributes: {
    // What the public pages keep in a browser, for the privacy notice's cookies section.
    'core.browser-storage': [
      { id: 'public-site.tell-me-about', names: ['Shows you asked to hear about'], kind: 'storage', purpose: 'So the button remembers you pressed it', essential: false, order: 210 },
    ],
    // ::whats-on in a theatre's own page, such as the starter home page.
    'core.public-component': [
      { id: 'whats-on', component: 'PublicSiteWhatsOn', alias: 'whats-on', description: 'What is on: every production with a date to come, or the soonest few (limit), narrowed by category, season or venue (slugs), as a grid or a list (layout).' },
    ],
    // Site readiness, in Admin's Theatre group after Vocabularies (core part 6): it covers the whole
    // site, brand and venues included, and opens Admin to the communications officer too.
    'core.navigation': [
      { id: 'public-site.readiness', menu: 'admin', group: 'theatre', to: '/admin/site-readiness', icon: 'i-lucide-list-checks', ability: 'public-site.readiness.view', order: 60 },
    ],
    'core.count': [{ id: 'public-site.readiness-outstanding', file: 'readiness-outstanding' }],
    // Two contributors applying at once to the front page or the production address (C-71, C-73).
    'core.health-check': [{ id: 'public-site.site-shape', file: 'site-shape' }],
    // Site readiness has items outstanding (core part 6, Admin overview).
    'core.home-card': [{ id: 'public-site.readiness', home: 'admin', ability: 'public-site.readiness.view', component: 'PublicSiteReadinessCard', urgency: 'info', count: 'public-site.readiness-outstanding' }],
  },

  abilities: defineAbilities('public-site', {
    'site.configure': ability(),
    'readiness.view': ability(),
  }),
})
