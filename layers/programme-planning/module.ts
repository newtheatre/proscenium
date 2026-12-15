// Programme planning (module `programme-planning`; docs/specs/programme-planning): a season's
// programme worked out on a board before it is scheduled. This file grows with the build; it
// declares what the code so far uses.
import { z } from 'zod'
import { ability, defineAbilities, defineModule, defineRecords, defineSettings, event, job, point, setting, task } from '#kit'
import { tables } from './server/db/schema'
import { NEEDS_OFFERED, NOTICE_KINDS, RIGHTS, TECH_NEED, WITHDRAWN_REASONS } from './shared/plans'

const change = 'programme-planning.plan.manage'
const entry = z.object({ entryId: z.string(), planId: z.string() })

export default defineModule({
  id: 'programme-planning',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',
  // Occupancy is the board's one read of a space's time (OC-01); person-busy its read of people's (W7).
  // The call (PP-08) is a form in the season's slot; the board's decisions move its response through forms.
  requires: ['occupancy', 'person-busy', 'forms'],
  // Companies' merges move entries (G5).
  uses: ['companies'],

  // Part 6. Every number is a proposed default for the workshops.
  settings: defineSettings('programme-planning', {
    'board.changeover': setting.duration({ default: '30m', min: '0m', max: '12h', change, audience: 'staff' }),
    'board.snap': setting.choice({ default: '5', options: ['5', '10', '15', '30'], change, audience: 'staff' }),
    'board.day-starts': setting.time({ default: '09:00', change, audience: 'staff' }),
    'board.day-ends': setting.time({ default: '00:00', change, audience: 'staff' }),
    'publish.productions': setting.boolean({ default: true, change, audience: 'staff' }),
    'notices.send': setting.choice({ default: 'automatic', options: ['automatic', 'manual'], change, audience: 'staff' }),
    'notices.gather': setting.duration({ default: '30m', min: '0m', max: '24h', change, audience: 'staff' }),
    'plans.close-after': setting.duration({ default: '1d', min: '0d', max: '90d', change, audience: 'staff' }),
    'retention.unsuccessful': setting.duration({ default: '730d', min: '182d', max: '2555d', change, audience: 'staff', onChange: 'confirm', confirmNotes: '/api/programme-planning/retention/notes' }),
  }),

  records: defineRecords('programme-planning', {
    plan: { table: 'programme_planning_plans', parent: 'core.season' },
    entry: { table: 'programme_planning_entries', parent: 'programme-planning.plan', owner: 'applicant_account_id' },
  }),

  // Part 6. Who programmes is a grant on a season, so a festival's programmers cannot move the
  // autumn season's shows.
  abilities: defineAbilities('programme-planning', {
    'plan.view': ability({ on: 'core.season', audit: false }),
    'plan.manage': ability({ on: 'core.season', implies: ['plan.view', 'placement.manage', 'entry.manage'] }),
    'placement.manage': ability({ on: 'core.season', implies: ['plan.view'] }),
    'entry.view': ability({ on: 'programme-planning.plan', audit: false, implies: ['plan.view'] }),
    'entry.manage': ability({ on: 'programme-planning.plan', implies: ['entry.view'] }),
    'plan.publish': ability({ on: 'core.season', fresh: '12h', implies: ['plan.view'] }),
    'entry.decide': ability({ on: 'programme-planning.entry', owner: 'refuses', implies: ['entry.view'] }),
  }),

  tables,

  // N1, N4: telling acts their slots, after a publish and as changes settle.
  jobs: {
    'programme-planning.send-slot-notices': job({ payload: z.object({ planId: z.string(), published: z.boolean().optional() }), lane: 'prompt' }),
  },

  // PP-24: unsuccessful entries past the retention period go, so a shortened period bites within a week.
  tasks: {
    'programme-planning.sweep-unsuccessful': task({ weeklyOn: { day: 'monday', at: '04:20' } }),
    // U8: a plan closes once its season is over by `plans.close-after`.
    'programme-planning.close-plans': task({ dailyAt: '04:25' }),
  },

  // PP-29: a season's board days from another module, such as a festival's own days.
  points: {
    'programme-planning.board-days': point({ kind: 'code', contract: 'board-days' }),
    // PP-43: where else a person deals with an accepted entry, such as Companies' engagement, linked from My entries.
    'programme-planning.entry-links': point({ kind: 'code', contract: 'entry-links' }),
  },

  contributes: {
    // PP-42: the company a festival call's proposal named, for Companies to find or make at acceptance.
    'companies.entry-company': [{ id: 'programme-planning.call', file: 'call' }],
    // P1: pencils take a space tentatively and yield to everything.
    'core.space-busy': [{ id: 'programme-planning.pencils', file: 'pencils' }],
    // P2: an entry's people are pencilled too, advisory, so Rehearsals and Availability see it.
    'core.person-busy': [{ id: 'programme-planning.pencils', file: 'pencils' }],
    // W8: what an entry may need and a space may offer; the theatre's own from the first time it is on.
    'core.vocabulary': [{
      id: TECH_NEED,
      label: 'Tech needs',
      description: 'What a show may need from a space, and what each space offers, so the board can warn when they do not match.',
      ordering: 'alphabetical' as const,
      terms: NEEDS_OFFERED.map(label => ({ slug: label.toLowerCase().replaceAll(' ', '-'), label })),
    }],
    'core.navigation': [
      { id: 'programme-planning.mine', menu: 'account', group: 'theatre', to: '/account/entries', icon: 'i-lucide-clapperboard', ability: 'signed-in', order: 46, count: 'programme-planning.mine', hideEmpty: true },
      { id: 'programme-planning.plans', menu: 'console', area: 'core.seasons', group: 'programme', section: 'everyday', to: '/console/programme', match: '/console/programme/plans', icon: 'i-lucide-layout-dashboard', ability: 'programme-planning.plan.view', order: 12 },
      // Screen 11, PP-23: set up from the board's cog as well as in Admin.
      { id: 'programme-planning.spaces', menu: 'admin', group: 'modules', to: '/admin/modules/programme-planning/spaces', icon: 'i-lucide-door-open', ability: 'programme-planning.plan.manage', order: 70, settingsIn: ['programme-planning.plans'] },
    ],
    // PP-20: an act's slots, the first time in full and after that only what changed (N3).
    'core.notification-type': [{
      id: 'programme-planning.slots',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const, 'inbox' as const],
      variables: { title: 'text' as const, slots: 'text' as const },
      link: '/account/entries',
      wording: { 'en-GB': { subject: 'When and where {{ title }} is on', body: '{{ theatre }} has placed **{{ title }}**:\n\n{{ slots }}', action: 'See my entries' } },
    }, {
      id: 'programme-planning.slots-changed',
      category: 'transactional' as const,
      side: 'audience' as const,
      channels: ['email' as const, 'inbox' as const],
      variables: { title: 'text' as const, slots: 'text' as const },
      link: '/account/entries',
      wording: { 'en-GB': { subject: 'A change to when {{ title }} is on', body: 'What has changed for **{{ title }}**:\n\n{{ slots }}', action: 'See my entries' } },
    }],
    // Screen 12, PP-22: My entries, shown to somebody who has applied.
    'core.account-section': [
      { id: 'programme-planning.mine', target: 'account' as const, side: 'audience' as const, ability: 'signed-in', component: 'ProgrammePlanningMine', order: 46, to: '/account/entries', icon: 'i-lucide-clapperboard', count: 'programme-planning.mine', hideEmpty: true },
    ],
    'core.count': [{ id: 'programme-planning.mine', file: 'mine' }, { id: 'programme-planning.to-decide', file: 'to-decide' }],
    // PP-38: the call's proposals waiting for a decision, under Needs doing.
    'core.home-card': [{ id: 'programme-planning.to-decide', home: 'console', ability: 'programme-planning.entry.decide', component: 'ProgrammePlanningToDecideCard', urgency: 'today', count: 'programme-planning.to-decide' }],
    'core.merge-handler': [{ id: 'programme-planning.settle-people', file: 'people' }],
    // E6: an erased applicant's candidates leave the board in the erasure.
    'core.erasure-handler': [{ id: 'programme-planning.applicants', file: 'applicants' }],
    // C1 to C3: one form per season; forms has no payment, so none can be taken.
    'forms.slot': [{ id: 'programme-planning.call', subject: 'core.season', attach: 'programme-planning.plan.manage', label: 'programme-planning.forms.call.label', limit: 1, listedByHost: true, named: true, to: '/console/programme/{subject}/call' }],
    'forms.outcome-action': [{ id: 'programme-planning.make-entry', file: 'make-entry' }, { id: 'programme-planning.accept-entry', file: 'accept-entry' }],
    'forms.template': [{ id: 'programme-planning.call', file: 'call' }, { id: 'programme-planning.festival-call', file: 'festival-call' }],
    // PP-17: a call can ask which offered slots a proposer would like.
    'forms.source': [{ id: 'programme-planning.offered-slot', file: 'offered-slot' }, { id: 'programme-planning.collection', file: 'collection' }],
    'core.record-resolver': [
      { id: 'programme-planning.plan', file: 'plan' },
      { id: 'programme-planning.entry', file: 'entry' },
    ],
    // Part 6, presets (question 5): the programmer holds the module; others look.
    'core.role-preset': [
      { id: 'programme-planning.programmer', key: 'programmer', name: 'Programmer', description: 'Plans a season\'s programme on the board.', abilities: ['programme-planning.plan.manage', 'programme-planning.plan.publish', 'programme-planning.entry.decide'] },
    ],
  },

  events: {
    // N4: a told slot changed in core, so its act is owed a word.
    listens: {
      'core.performance.rescheduled': 'performance-changed',
      'core.performance.moved': 'performance-changed',
      'core.performance.cancelled': 'performance-changed',
      // N7: an act's place in a host's line-up is part of what it was told.
      'core.line-up.changed': 'performance-changed',
      // E8: a cancelled production's entry is withdrawn.
      'core.production.cancelled': 'production-cancelled',
      // PP-11: a proposal declined in review or withdrawn by its proposer leaves the board.
      'forms.response.decided': 'response-decided',
      'forms.response.withdrawn': 'response-withdrawn',
      // Companies' G5: entries follow a company merge and its undo.
      'companies.company.merged': 'company-merged',
    },
    announces: {
      'programme-planning.plan.started': event({ version: 1, payload: z.object({ planId: z.string(), seasonId: z.string() }), internal: true }),
      'programme-planning.entry.added': event({ version: 1, payload: entry, internal: true }),
      // E4: Companies opens the engagement and Productions reads the rights status from it.
      'programme-planning.entry.accepted': event({
        version: 1,
        payload: z.object({ entryId: z.string(), seasonId: z.string(), productionId: z.string(), applicantAccountId: z.string().nullable(), companyId: z.string().nullable(), rightsStatus: z.enum(RIGHTS) }),
        internal: true,
      }),
      'programme-planning.entry.declined': event({ version: 1, payload: z.object({ entryId: z.string(), reason: z.enum(['staff', 'call']) }), internal: true }),
      'programme-planning.entry.withdrawn': event({ version: 1, payload: z.object({ entryId: z.string(), reason: z.enum(WITHDRAWN_REASONS) }), internal: true }),
      // U4: Festival announces a festival that opens with its programme.
      'programme-planning.slots.told': event({ version: 1, payload: z.object({ entryId: z.string(), kind: z.enum(NOTICE_KINDS) }), internal: true }),
      'programme-planning.plan.published': event({ version: 1, payload: z.object({ planId: z.string(), seasonId: z.string(), scheduledCount: z.number().int() }) }),
    },
  },
})
