// Festival (module `festival`; docs/specs/festival): a season run as a festival, with its days, a
// public timetable and its own words. This file grows with the build; it declares what the code so far uses.
import { z } from 'zod'
import { ability, defineAbilities, defineModule, defineRecords, defineSettings, event, job, point, setting, task } from '#kit'
import { tables } from './server/db/schema'
import { LIMITS } from './shared/festival'
import { SITE_SHAPES } from './shared/site'

const change = 'festival.settings.manage'
const festival = z.object({ festivalId: z.string(), seasonId: z.string() })

export default defineModule({
  id: 'festival',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',
  switchable: true,
  // The festival's public feed is written by the calendar writer, and My plan joins the personal feed.
  requires: ['calendar-feed'],
  // The funder return is a ready-made report when Reports is on; the board offers the festival's days;
  // an exhibition's works are a section of its public production page; an act's engagement shows the festival.
  uses: ['reports', 'programme-planning', 'public-site', 'companies'],

  // Part 6. A festival's own words are columns on its row; these are the words when it sets none.
  settings: defineSettings('festival', {
    'wording.event': setting.text({ default: 'event', minLength: 1, maxLength: 30, change, audience: 'public' }),
    'wording.events': setting.text({ default: 'events', minLength: 1, maxLength: 30, change, audience: 'public' }),
    'wording.festival': setting.text({ default: 'festival', minLength: 1, maxLength: 30, change, audience: 'public' }),
    'timetable.next-window': setting.duration({ default: '1h', min: '15m', max: '3h', change, audience: 'public', quotable: true }),
    'plan.travel-time': setting.duration({ default: '10m', min: '0m', max: '1h', change, audience: 'public', quotable: true }),
    'plan.max-entries': setting.integer({ default: 200, min: 20, max: LIMITS.planMax, change, audience: 'staff' }),
    'plan.notify': setting.boolean({ default: true, change, audience: 'public' }),
    'sheet.notes-keep-for': setting.duration({ default: '365d', min: '30d', max: '2555d', change, audience: 'staff', onChange: 'confirm' }),
    // AT-1, AT-4: when a control tile turns amber, and how often control and the Live sheet read again.
    'control.warn-at': setting.integer({ default: 90, min: 50, max: 100, change, audience: 'staff' }),
    'control.refresh': setting.duration({ default: '30s', min: '10s', max: '5m', change, audience: 'staff' }),
    // TT-10 to TT-13: whether / and the menu belong to the theatre or to the current festival.
    'site.shape': setting.choice({ default: 'theatre', options: [...SITE_SHAPES], change, audience: 'staff', onChange: 'confirm', confirmNotes: '/api/festival/site/shape-notes' }),
    'plan.keep-for': setting.duration({ default: '90d', min: '7d', max: '730d', change, audience: 'public', quotable: true, onChange: 'confirm' }),
  }),

  records: defineRecords('festival', {
    festival: { table: 'festival_festivals', parent: 'core.season' },
    exhibition: { table: 'festival_exhibitions', parent: 'core.production' },
    work: { table: 'festival_works', parent: 'festival.exhibition', owner: 'artist_account_id' },
  }),

  // Part 6. A festival is managed on its season, so a festival's director need not manage every season.
  abilities: defineAbilities('festival', {
    'festival.manage': ability({ on: 'core.season', implies: ['timetable.preview'] }),
    'timetable.preview': ability({ on: 'core.season', audit: false }),
    // VD-3, VD-5: sheets are site-wide; each contributed section carries its own ability.
    'sheet.view': ability({}),
    'sheet.note': ability({ implies: ['sheet.view'] }),
    'control.view': ability({ implies: ['sheet.view'] }),
    'attendance.view': ability({}),
    // FE-10, FE-25: an exhibition's works, managed on its production.
    'work.manage': ability({ on: 'core.production' }),
    // WK-8: the linked artist's takedown, held through the owner grant alone.
    'work.take-down': ability({ on: 'festival.work', owner: 'grants' }),
    'settings.manage': ability({ risk: 'privileged' }),
  }),

  tables,

  events: {
    announces: {
      'festival.festival.announced': event({ version: 1, payload: festival, internal: false }),
      'festival.festival.archived': event({ version: 1, payload: festival, internal: false }),
      'festival.work.taken-down': event({ version: 1, payload: z.object({ workId: z.string(), productionId: z.string() }), internal: false }),
    },
    // FS-4: archiving a season archives its festival.
    listens: {
      'core.season.archived': 'season-archived',
      // FS-2: a with-plan festival opens when its season's programme is published, or its season after it.
      'programme-planning.plan.published': 'open-with-plan',
      'core.season.published': 'season-published',
      // PL-5: planners told of a change to a starred performance.
      'core.performance.rescheduled': 'tell-planners',
      'core.performance.moved': 'tell-planners',
      'core.performance.cancelled': 'tell-planners',
    },
  },

  tasks: {
    // FS-2: announces each festival that opens at a set time once that time has passed.
    'festival.open-timetables': task({ every: '5m' }),
    // PL-8: plans go once their festival is long enough over.
    'festival.prune-plans': task({ dailyAt: '03:30' }),
    // Day notes go once their festival is long enough over.
    'festival.prune-notes': task({ dailyAt: '04:25' }),
  },

  jobs: {
    // PL-5: one performance's planners, a chunk at a time, each run queueing the next.
    'festival.tell-planners': job({ payload: z.object({ performanceId: z.string(), change: z.enum(['rescheduled', 'moved', 'cancelled']), after: z.string().optional() }), lane: 'prompt' }),
  },

  // Part 4: what other modules tell a festival. Festival works without any of them.
  points: {
    'festival.told-elsewhere': point({ kind: 'code', contract: 'told-elsewhere' }),
    'festival.headcount': point({ kind: 'code', contract: 'headcount' }),
    'festival.sheet-section': point({ kind: 'code', contract: 'sheet-section' }),
  },

  contributes: {
    'core.navigation': [
      { id: 'festival.festivals', menu: 'console', area: 'core.seasons', group: 'programme', section: 'everyday', to: '/console/festival', match: '/console/festival', icon: 'i-lucide-tent', ability: ['festival.festival.manage', 'festival.timetable.preview'], order: 13 },
      { id: 'festival.plans-mine', menu: 'account', group: 'theatre', to: '/account/plan', icon: 'i-lucide-star', ability: 'signed-in', order: 44, count: 'festival.plans-mine', hideEmpty: true },
      { id: 'festival.works-mine', menu: 'account', group: 'theatre', to: '/account/works', icon: 'i-lucide-frame', ability: 'signed-in', order: 38, count: 'festival.works-mine', hideEmpty: true },
      { id: 'festival.control', menu: 'live', to: '/live/festival', icon: 'i-lucide-layout-grid', ability: 'festival.control.view', order: 30 },
    ],
    'core.record-resolver': [{ id: 'festival.festival', file: 'festival' }, { id: 'festival.exhibition', file: 'exhibition' }, { id: 'festival.work', file: 'work' }],
    'core.record-tab': [{ id: 'festival.works', record: 'core.production', ability: 'festival.work.manage', component: 'FestivalProductionWorks', order: 70 }],
    // A work's image is a file of its own, never a gallery photo: the image is the work, its rights the artist's.
    'core.file-slot': [{ id: 'festival.map', owner: 'festival.festival', ability: 'festival.festival.manage', accepts: ['png' as const, 'jpeg' as const, 'webp' as const], limit: 'core.files.image-limit', access: 'public' as const, textClass: 'public' as const, clean: true }, { id: 'festival.work-image', owner: 'festival.work', ability: 'festival.work.manage', accepts: ['png' as const, 'jpeg' as const, 'webp' as const], limit: 'core.files.image-limit', access: 'public' as const, textClass: 'public' as const, clean: true }],
    'public-site.production-section': [{ id: 'festival.works', file: 'works' }],
    'companies.engagement-panel': [{ id: 'festival.information', file: 'information' }],
    // The festival site (TT-10 to TT-13), each only while festival.site.shape is `festival`.
    'public-site.front-page': [{ id: 'festival.site', file: 'site' }],
    'public-site.menu': [{ id: 'festival.site', file: 'site' }],
    'public-site.production-address': [{ id: 'festival.site', file: 'site' }],
    'public-site.venue-section': [{ id: 'festival.site', file: 'site' }],
    'public-site.venue-mark': [{ id: 'festival.site', file: 'site' }],
    // A2: My works, only for an artist with a linked work; erasure keeps the name and drops the link (WK-9).
    'core.account-section': [
      // A1: My plan across every festival, only for someone who has starred in one.
      { id: 'festival.plans-mine', target: 'account' as const, side: 'audience' as const, ability: 'signed-in', component: 'FestivalMyPlans', order: 44, to: '/account/plan', icon: 'i-lucide-star', count: 'festival.plans-mine', hideEmpty: true },
      { id: 'festival.works-mine', target: 'account' as const, side: 'members' as const, ability: 'signed-in', component: 'FestivalMyWorks', order: 38, to: '/account/works', icon: 'i-lucide-frame', count: 'festival.works-mine', hideEmpty: true },
    ],
    'core.count': [{ id: 'festival.works-mine', file: 'works-mine' }, { id: 'festival.plans-mine', file: 'plans-mine' }, { id: 'festival.running-today', file: 'running-today' }],
    // While a festival is on, the console's home leads to its control screen and the day's sheets.
    'core.home-card': [{ id: 'festival.today', home: 'console', ability: 'festival.control.view', component: 'FestivalTodayHomeCard', urgency: 'today', count: 'festival.running-today' }],
    'core.erasure-handler': [{ id: 'festival.works', file: 'works' }],
    'core.public-wording': [{ id: 'festival.wording', file: 'wording' }],
    'core.calendar-feed': [{ id: 'festival.plan', file: 'plan', from: ['core_productions.title', 'core_spaces.name', 'core_venues.name'] }],
    'core.upcoming': [{ id: 'festival.plan', file: 'plan' }],
    'core.browser-storage': [
      { id: 'festival.device-plan', names: ['Events you starred before signing in'], kind: 'storage', purpose: 'So the events you star are kept on this device until you sign in', essential: false, order: 300 },
      { id: 'festival.timetable-view', names: ['proscenium-timetable-view'], kind: 'cookie', purpose: 'So the timetable stays as a list or a grid, as you last chose', lasts: '1 year', essential: false, order: 301 },
    ],
    'core.privacy-record': [
      { id: 'festival.plans', holds: 'The festival events you star', why: 'To remind you what you chose and tell you of changes', basis: 'Our legitimate interests in helping you plan your festival', keptFor: 'festival.plan.keep-for', order: 450 },
    ],
    'core.role-preset': [
      { id: 'festival.front-of-house-manager', key: 'front-of-house-manager', name: 'Front of house manager', description: 'Watches festival control, reads venue-day sheets and attendance, and leaves hand-over notes.', abilities: ['festival.sheet.note', 'festival.control.view', 'festival.attendance.view'], opensMembersArea: true },
      { id: 'festival.technical-manager', key: 'technical-manager', name: 'Technical manager', description: 'Watches festival control, reads venue-day sheets and leaves hand-over notes.', abilities: ['festival.sheet.note', 'festival.control.view'], opensMembersArea: true },
      { id: 'festival.committee-member', key: 'committee-member', name: 'Committee member', description: 'Reads venue-day sheets and festival attendance.', abilities: ['festival.sheet.view', 'festival.attendance.view'], opensMembersArea: true },
    ],
    'core.notification-topic': [{ id: 'festival.plan', side: 'audience' as const, order: 80 }],
    'core.notification-type': [{
      // WK-8: staff who manage the production's works, when the artist takes one down.
      id: 'festival.work-taken-down',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/console/programme/productions/{{ productionId }}?tab=festival.works',
      variables: { title: 'text' as const, artist: 'text' as const, production: 'text' as const, what: 'text' as const, productionId: 'text' as const },
      wording: {
        'en-GB': {
          subject: '{{ artist }} took down {{ title }}',
          body: '{{ artist }} {{ what }}: **{{ title }}**, in {{ production }}. It has changed on the public page already.',
          action: 'See the works',
        },
      },
    }, {
      // PL-5: a starred performance moved, rescheduled or cancelled, to those Box office does not already tell.
      id: 'festival.plan-changed',
      category: 'optional' as const,
      side: 'audience' as const,
      channels: ['email' as const, 'inbox' as const],
      topic: 'festival.plan',
      digest: true,
      link: '/festival/{{ slug }}/plan',
      variables: { title: 'text' as const, what: 'text' as const, now: 'text' as const, festival: 'text' as const, slug: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'A change to {{ title }}',
          body: '**{{ title }}**, which you starred in your {{ festival }} plan, {{ what }}.\n\n{{ now }}',
          action: 'See my plan',
        },
      },
    }],
    // Practice mode: control over a running festival with door counts, and one space's Live sheet.
    'core.practice-scenario': [
      {
        id: 'festival.control',
        version: 1,
        label: 'festival.practice.control',
        summary: 'festival.practice.control-summary',
        minutes: 5,
        needs: ['festival', 'box-office'],
        samples: ['core.tonight', 'core.busy-day', 'festival.running', 'box-office.door-counts'],
        start: '/live/festival',
        routes: ['/live/festival'],
        abilities: ['festival.control.view'],
      },
      {
        id: 'festival.sheet',
        version: 1,
        label: 'festival.practice.sheet',
        summary: 'festival.practice.sheet-summary',
        minutes: 5,
        needs: ['festival'],
        samples: ['core.tonight', 'core.busy-day', 'festival.running'],
        start: '/live/festival/{busy}',
        routes: ['/live/festival'],
        abilities: ['festival.sheet.note'],
        tasks: [{ id: 'note', label: 'festival.practice.note' }],
      },
    ],
    'core.practice-sample': [{ id: 'festival.running', file: 'running' }],
    'core.practice-check': [{ id: 'festival.sheet', file: 'sheet' }],
    // AT-2: stars and planners as figures, and the funder return as a ready-made report.
    'core.measure': [{ id: 'festival.stars', file: 'stars' }, { id: 'festival.planners', file: 'planners' }],
    'reports.report': [{
      id: 'festival.attendance-return',
      label: 'festival.ready-made.attendance-return',
      description: 'festival.ready-made.attendance-return.description',
      area: 'box-office',
      scope: 'season',
      period: 'scope',
      breakdown: 'day',
      figures: ['box-office.headcount-in', 'box-office.walk-ups', 'festival.stars'],
      chart: 'bar',
      ability: 'festival.attendance.view',
      order: 40,
    }],
    'programme-planning.board-days': [{ id: 'festival.days', file: 'festival' }],
    'core.health-check': [
      { id: 'festival.days-outside-season', file: 'days-outside-season' },
      { id: 'festival.no-columns', file: 'no-columns' },
    ],
  },
})
