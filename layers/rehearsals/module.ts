// Rehearsals (module `rehearsals`, third round spec 5; docs/specs/rehearsals): a production's
// rehearsal calls, who is called, their rooms through Spaces, and call sheets. The gate (RH-01 to
// RH-04) is a call and its room booking saved, moved and cancelled together. This file grows with the build.
import { z } from 'zod'
import { ability, code, defineAbilities, defineModule, defineRecords, defineSettings, event, job, setting, task } from '#kit'
import { tables } from './server/db/schema'
import { CALL_KINDS, CALL_KIND_VOCABULARY, ROOM_LOST_REASONS } from './shared/states'
import { notificationTopics, notificationTypes } from './notifications'

const change = 'rehearsals.settings.manage'
const call = { callId: z.string(), productionId: z.string() }
const times = { startsAt: z.number().int(), endsAt: z.number().int() }

export default defineModule({
  id: 'rehearsals',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',
  requires: ['productions', 'spaces', 'occupancy', 'availability', 'calendar-feed', 'person-busy'],

  // Part 6. Every number is a proposed default for the workshops.
  settings: defineSettings('rehearsals', {
    'calls.default-start': setting.time({ default: '19:00', min: '00:00', max: '23:55', change, audience: 'staff' }),
    'calls.default-length': setting.duration({ default: '3h', min: '15m', max: '16h', units: ['hour', 'minute'], change, audience: 'staff' }),
    'calls.max-hours-a-day': setting.duration({ default: '6h', min: '1h', max: '16h', units: ['hour'], change, audience: 'staff' }),
    'calls.latest-end': setting.time({ default: '23:00', min: '18:00', max: '23:59', change, audience: 'staff' }),
    'calls.ask-to-confirm': setting.boolean({ default: false, change, audience: 'signed-in' }),
    'drafts.expire-after': setting.duration({ default: '7d', min: '1d', max: '90d', units: ['day'], change, audience: 'staff' }),
    'schedule.team-sees': setting.choice({ default: 'full', options: ['full', 'own'], change, audience: 'signed-in' }),
    'sheets.tell-uncalled': setting.boolean({ default: false, change, audience: 'signed-in' }),
    'changes.coalesce': setting.duration({ default: '10m', min: '0m', max: '60m', units: ['minute'], change, audience: 'staff' }),
    'changes.short-notice': setting.duration({ default: '24h', min: '0m', max: '7d', units: ['day', 'hour', 'minute'], change, audience: 'signed-in' }),
    'reminders.before': setting.duration({ default: '3h', min: '0m', max: '2d', units: ['day', 'hour', 'minute'], change, audience: 'signed-in' }),
    'rooms.warn-before': setting.duration({ default: '48h', min: '1h', max: '14d', units: ['day', 'hour'], change, audience: 'staff' }),
    'attendance.enabled': setting.boolean({ default: false, change, audience: 'staff' }),
    'reports.send-to': setting.choice({ default: 'team-without-cast', options: ['team', 'team-without-cast', 'leads'], change, audience: 'staff' }),
    'attendance.keep-for': setting.duration({ default: '2y', min: '90d', max: '7y', units: ['year', 'month', 'day'], change, audience: 'public', quotable: true, onChange: 'confirm' }),
  }),

  // A grant on a production reaches its schedule, calls and reports (part 4).
  records: defineRecords('rehearsals', {
    schedule: { table: 'rehearsals_schedules', parent: 'core.production' },
    call: { table: 'rehearsals_calls', parent: 'rehearsals.schedule' },
    report: { table: 'rehearsals_reports', parent: 'rehearsals.call' },
  }),

  // Part 6, declared as the routes that need them land. Your own calls need no ability.
  abilities: defineAbilities('rehearsals', {
    'schedule.read': ability({ on: 'rehearsals.schedule', audit: false }),
    'schedule.view': ability({ on: 'rehearsals.schedule', audit: false, implies: ['schedule.read'] }),
    'schedule.manage': ability({ on: 'rehearsals.schedule', implies: ['schedule.view'] }),
    'settings.manage': ability({ risk: 'privileged' }),
    // RH-51 (R3-27): each person's hours attended, read only through Reports' person figures.
    'person-hours.read': ability({ risk: 'privileged', audit: 'read' }),
  }),
  // R3-28: a team lead runs the schedule; a team member reads its published calls (rule V2).
  factOffers: { 'productions.team-lead': ['rehearsals.schedule.manage'], 'productions.team-member': ['rehearsals.schedule.read'] },

  tables,

  events: {
    announces: {
      // R2: a report or an addition sent.
      'rehearsals.report.sent': event({ version: 1, payload: z.object({ reportId: z.string(), ...call }), internal: true }),
      'rehearsals.call.published': event({ version: 1, payload: z.object({ ...call, ...times, kindSlug: code(), sheetId: z.string().nullable() }), internal: true }),
      'rehearsals.call.changed': event({ version: 1, payload: z.object({ ...call, ...times, kindSlug: code(), version: z.number().int(), oldStartsAt: z.number().int(), oldEndsAt: z.number().int() }), internal: true }),
      // kindRemains: another call of this kind for the production still stands (published or done).
      'rehearsals.call.cancelled': event({ version: 1, payload: z.object({ ...call, kindSlug: code(), kindRemains: z.boolean() }), internal: true }),
      'rehearsals.call.room-lost': event({ version: 1, payload: z.object({ ...call, reason: z.enum(ROOM_LOST_REASONS) }), internal: true }),
    },
    // B4: every move of a room booking, kept only for those whose origin is a call.
    listens: {
      'spaces.booking.confirmed': 'room-changed',
      'spaces.booking.declined': 'room-changed',
      'spaces.booking.withdrawn': 'room-changed',
      'spaces.booking.expired': 'room-changed',
      'spaces.booking.bumped': 'room-changed',
      'spaces.booking.cancelled': 'room-changed',
      'spaces.booking.changed': 'room-changed',
      // U3 and L1: the team and the production moving on.
      'productions.team-member.left': 'team-left',
      'core.production.cancelled': 'production-closed',
      'core.production.withdrawn': 'production-closed',
    },
  },

  jobs: {
    // N2, N3: telling the people a published call's changes affect, gathered over rehearsals.changes.coalesce.
    'rehearsals.tell-changes': job({ payload: z.object({ callId: z.string() }), retries: 3 }),
  },

  tasks: {
    // Part 3's sweep: Done, expired drafts, reminders (N4) and the confirmation nudge (A2).
    'rehearsals.sweep-calls': task({ every: '15m' }),
  },

  contributes: {
    'core.vocabulary': [{
      id: CALL_KIND_VOCABULARY,
      label: 'Rehearsal call kinds',
      description: 'What a rehearsal call is for. Each kind books its room for a Spaces purpose.',
      terms: CALL_KINDS.map(k => ({ slug: k.slug, label: k.label })),
    }],
    'core.record-resolver': [
      { id: 'rehearsals.schedule', file: 'schedule' },
      { id: 'rehearsals.call', file: 'call' },
      { id: 'rehearsals.report', file: 'report' },
    ],
    // Part 5: the members' workspace tab. Team members reach it with schedule.read once it lands.
    'core.navigation': [{ id: 'rehearsals.mine', menu: 'account', group: 'theatre', to: '/account/rehearsals', icon: 'i-lucide-clapperboard', ability: 'signed-in', order: 33, count: 'rehearsals.mine', hideEmpty: true }, { id: 'rehearsals.week', menu: 'console', area: 'core.calendar', group: 'programme', section: 'everyday', to: '/console/rehearsals', icon: 'i-lucide-calendar-range', ability: 'rehearsals.schedule.view', order: 20 }, { id: 'rehearsals.kinds', menu: 'admin', group: 'modules', to: '/admin/modules/rehearsals/kinds', icon: 'i-lucide-clapperboard', ability: 'rehearsals.settings.manage', order: 60 }],
    // RH-39: published calls on the production's timeline.
    'productions.schedule-entry': [{ id: 'rehearsals.calls', file: 'calls' }],
    'productions.workspace-tab': [{ id: 'rehearsals.rehearsals', ability: 'rehearsals.schedule.view', component: 'RehearsalsWorkspaceTab', order: 30 }],
    // Setting up Rehearsals (part 5): the call kinds and the room purpose each uses, not required.
    'core.setup-step': [{ id: 'rehearsals.call-kinds', file: 'call-kinds' }],
    'core.privacy-record': [{ id: 'rehearsals.calls', holds: 'Which rehearsals you were called to, whether you said you could come and whether you came', why: 'To plan rehearsals and, where the production takes attendance, to know who came', basis: 'Our legitimate interests in running rehearsals', keptFor: 'rehearsals.attendance.keep-for', order: 500 }],
    'core.notification-topic': notificationTopics,
    'core.notification-type': notificationTypes,
    // V4: each person's own published calls in core's one calendar feed, titled by production and kind only.
    // My account lists My rehearsals once the person has a call to go to.
    'core.count': [{ id: 'rehearsals.mine', file: 'mine' }, { id: 'rehearsals.this-week', file: 'this-week' }, { id: 'rehearsals.actions', file: 'actions' }],
    // I-24 (R3-27): hours attended per person, for Reports only.
    'core.person-measure': [{ id: 'rehearsals.person-hours-attended', file: 'person-hours-attended' }],
    // R2 and M4: a department's open report actions on its lead's home, and anyone's calls this week.
    'core.home-card': [
      { id: 'rehearsals.this-week', home: 'members', ability: 'signed-in', component: 'RehearsalsThisWeekCard', urgency: 'info', count: 'rehearsals.this-week' },
      { id: 'rehearsals.actions', home: 'members', ability: 'signed-in', component: 'RehearsalsActionsCard', urgency: 'info', count: 'rehearsals.actions' },
    ],
    'core.calendar-feed': [{ id: 'rehearsals.calls', file: 'calls', from: ['core_productions.title', 'core_terms.label', 'core_venues.name', 'core_spaces.name'] }],
    // F3: published calls are commitments for other planners' warnings; each unit is a group to plan for.
    'core.person-busy': [{ id: 'rehearsals.calls', file: 'calls' }],
    'availability.group': [{ id: 'rehearsals.units', file: 'units' }],
    'availability.target': [{ id: 'rehearsals.call', file: 'call' }],
  },
})
