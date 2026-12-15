// Reports (spec "Reports", stories REP-04 onwards): reads figures from every module through
// core.measure, and figures per person through core.person-measure, which only it may read. It keeps
// no figures of its own; a page reads each one live, and a copy keeps its answer as files.
import { z } from 'zod'
import { ability, defineAbilities, defineModule, defineRecords, defineSettings, event, job, point, setting, task } from '#kit'
import { PAUSE_REASONS, tables } from './server/db/schema'
import { AREAS, PERIOD_RULES, SCOPE_KINDS } from './shared/reports'

const change = 'reports.settings.manage'
const DAYS = ['year', 'month', 'week', 'day'] as const

const KEY = /^[a-z][a-z0-9]*(-[a-z0-9]+)*\.[a-z][a-z0-9]*(-[a-z0-9]+)*$/

export default defineModule({
  id: 'reports',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',
  // Governance holds the committee posts a report is pinned to, and their handover packs (REP-26).
  uses: ['governance'],

  settings: defineSettings('reports', {
    'runs.keep-for': setting.duration({ default: '730d', min: '30d', max: '2555d', units: DAYS, change, audience: 'staff', onChange: 'confirm' }),
    'runs.row-limit': setting.integer({ default: 20_000, min: 1000, max: 100_000, unit: 'reports.units.rows', change, audience: 'staff' }),
    'people.keep-for': setting.duration({ default: '90d', min: '1d', max: '365d', units: DAYS, change, audience: 'public', quotable: true, onChange: 'confirm' }),
    'schedules.send-at': setting.time({ default: '07:00', min: '00:00', max: '23:45', change, audience: 'staff' }),
    'schedules.per-owner': setting.integer({ default: 10, min: 1, max: 50, unit: 'reports.units.schedules', change, audience: 'staff' }),
    'builder.max-columns': setting.integer({ default: 60, min: 1, max: 200, unit: 'reports.units.columns', change, audience: 'staff' }),
  }),

  records: defineRecords('reports', {
    run: { table: 'reports_runs', owner: 'requested_by' },
    definition: { table: 'reports_definitions', owner: 'made_by' },
    schedule: { table: 'reports_schedules', owner: 'owner_id' },
    pin: { table: 'reports_pins' },
  }),

  abilities: defineAbilities('reports', {
    // Each figure still needs its own module's ability, so Reports never shows more than the module would.
    'report.view': ability({ on: 'core.production' }),
    'report.create': ability({ implies: ['report.view'] }),
    'report.manage': ability({ on: 'reports.definition', implies: ['report.create', 'run.view'] }),
    // A copy; the person who asked for it holds this as its owner, if they still hold its figures' abilities.
    'run.view': ability({ on: 'reports.run', owner: 'grants' }),
    'run.export': ability({ implies: ['run.view'] }),
    // Figures per named person (rules P1, P2): granted on purpose, and every read is audited.
    'people.view': ability({ risk: 'privileged', fresh: false, audit: 'read', implies: ['report.view'] }),
    // Downloading one (rule P4): made on the fly from the stored rows and never kept.
    'people.export': ability({ risk: 'privileged', implies: ['people.view'] }),
    // Sending to others, and pausing, resuming, taking over or ending any schedule (S1, S6); its owner holds it for their own.
    'schedule.manage': ability({ on: 'reports.schedule', owner: 'grants', implies: ['report.view'] }),
    'settings.manage': ability({ risk: 'privileged' }),
  }),

  tables,

  jobs: {
    // A copy is worked out on the bulk lane, so a large report never delays a ticket email (R2).
    'reports.run-report': job({ payload: z.object({ runId: z.string() }), lane: 'bulk' }),
  },

  tasks: {
    'reports.expire-runs': task({ dailyAt: '03:40' }),
    // Claims each due slot once and queues its run (S2, S3).
    'reports.run-schedules': task({ every: '15m' }),
  },

  // Internal: ids only, never a figure or a person (part 4).
  events: {
    announces: {
      'reports.run.finished': event({ version: 1, payload: z.object({ runId: z.string(), state: z.enum(['done', 'failed']), scheduleId: z.string().nullable() }), internal: true }),
      'reports.schedule.paused': event({ version: 1, payload: z.object({ scheduleId: z.string(), reason: z.enum(PAUSE_REASONS) }), internal: true }),
    },
  },

  points: {
    // A module's own breakdown key (B6): its name and its values, so a page can label rows and offer a filter.
    'reports.key': point({ kind: 'code', contract: 'report-key' }),
    // A ready-made report (rules K1 to K3): figures, a scope and period rule and a breakdown.
    'reports.report': point({
      kind: 'data',
      schema: z.object({
        id: z.string().regex(KEY),
        label: z.string(),
        description: z.string(),
        area: z.enum(AREAS),
        scope: z.enum(SCOPE_KINDS),
        period: z.enum(PERIOD_RULES),
        breakdown: z.string().optional(),
        figures: z.array(z.string().regex(KEY)).min(1).max(12), // not-policy: a ready-made report's width
        // Another module's figures that join only where that module is on (K4), such as Budgets' on Per-show finance.
        extraFigures: z.array(z.string().regex(KEY)).max(6).optional(), // not-policy: a ready-made report's width
        chart: z.enum(['bar', 'line']).optional(),
        ability: z.string(),
        order: z.number().int().optional(),
      }).strict(),
    }),
  },

  contributes: {
    'core.navigation-area': [{ id: 'reports.reports', group: 'reports', icon: 'i-lucide-chart-column', order: 10 }],
    'core.navigation': [
      { id: 'reports.reports', menu: 'console', area: 'reports.reports', group: 'reports', section: 'everyday', to: '/console/reports', icon: 'i-lucide-chart-column', ability: 'reports.report.view', order: 10 },
      { id: 'reports.schedules', menu: 'console', area: 'reports.reports', group: 'reports', section: 'everyday', to: '/console/reports/schedules', match: '/console/reports/schedules', icon: 'i-lucide-calendar-clock', ability: 'reports.report.view', order: 25 },
      { id: 'reports.runs', menu: 'console', area: 'reports.reports', group: 'reports', section: 'everyday', to: '/console/reports/runs', match: '/console/reports/runs', icon: 'i-lucide-files', ability: 'reports.report.view', order: 20 },
      { id: 'reports.figures', menu: 'console', area: 'reports.reports', group: 'reports', section: 'everyday', to: '/console/reports/figures', match: '/console/reports/figures', icon: 'i-lucide-sigma', ability: 'reports.report.view', order: 30 },
    ],
    'core.file-slot': [
      { id: 'reports.run-csv', owner: 'reports.run', ability: 'reports.run.view', accepts: ['csv' as const], limit: 'core.files.document-limit', access: 'record' as const, textClass: 'internal' as const, clean: false, source: 'server' as const },
      { id: 'reports.run-data', owner: 'reports.run', ability: 'reports.run.view', accepts: ['json' as const], limit: 'core.files.document-limit', access: 'record' as const, textClass: 'internal' as const, clean: false, source: 'server' as const },
    ],
    'core.file-access': [{ id: 'reports.run', file: 'run' }],
    'core.notification-topic': [{ id: 'reports.scheduled', side: 'members' as const, order: 80 }, { id: 'reports.copies', side: 'members' as const, order: 81 }],
    'core.notification-type': [{
      id: 'reports.scheduled-sent',
      category: 'optional' as const,
      side: 'members' as const,
      channels: ['email' as const],
      topic: 'reports.scheduled',
      digest: true,
      lane: 'bulk' as const,
      link: '/console/reports/runs/{{ run }}',
      variables: { report: 'text' as const, period: 'text' as const, figures: 'text' as const, run: 'text' as const },
      wording: {
        'en-GB': {
          subject: '{{ report }}: {{ period }}',
          body: '**{{ report }}** for {{ period }}.\n\n{{ figures }}\n\nOpen the copy for the full table.',
          action: 'Open the copy',
        },
      },
    }, {
      id: 'reports.run-ready',
      category: 'optional' as const,
      side: 'members' as const,
      channels: ['inbox' as const, 'email' as const],
      topic: 'reports.copies',
      lane: 'prompt' as const,
      link: '/console/reports/runs/{{ run }}',
      variables: { report: 'text' as const, result: 'text' as const, run: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Your copy of {{ report }} {{ result }}',
          body: 'Your copy of **{{ report }}** {{ result }}.',
          action: 'Open the copy',
        },
      },
    }, {
      id: 'reports.schedule-paused',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/console/reports/schedules',
      variables: { report: 'text' as const, reason: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'A scheduled report has stopped: {{ report }}',
          body: 'The schedule for **{{ report }}** has been paused because {{ reason }}. It sends nothing until someone resumes it or takes it over.',
          action: 'See schedules',
        },
      },
    }, {
      id: 'reports.recipient-skipped',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/console/reports/schedules',
      variables: { report: 'text' as const, person: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Someone was left out of {{ report }}',
          body: '{{ person }} no longer may see every figure in **{{ report }}**, so the scheduled email was not sent to them. Remove them from the schedule, or ask an admin to give them access.',
          action: 'See schedules',
        },
      },
    }],
    'core.privacy-record': [
      { id: 'reports.schedule-recipients', holds: 'Who receives which scheduled reports', why: 'So they can be sent', basis: 'Our legitimate interests in running the theatre', keptFor: 'While the schedule exists', order: 700 },
    ],
    // Numbers on a production (REP-18): its Sales and attendance, only where the person may read reports on it.
    'core.record-tab': [
      { id: 'reports.production', record: 'core.production', ability: 'reports.report.view', onRecord: true, component: 'ReportsProductionNumbers', order: 70, within: 'money' },
      { id: 'reports.season', record: 'core.season', ability: 'reports.report.view', onRecord: true, component: 'ReportsSeasonNumbers', order: 70 },
    ],
    // REP-25: the two reports across modules that only Reports may present (K3); each module's figures join where it is on (K4).
    'reports.report': [
      {
        id: 'reports.season',
        label: 'reports.ready-made.season',
        description: 'reports.ready-made.season.description',
        area: 'year',
        scope: 'season',
        period: 'scope',
        breakdown: 'production',
        figures: ['core.performances-count', 'core.capacity-scheduled'],
        extraFigures: ['box-office.tickets-sold', 'box-office.admitted', 'box-office.capacity-filled', 'box-office.net', 'bar.takings', 'budgets.spent'],
        chart: 'bar',
        ability: 'reports.report.view',
        order: 10,
      },
      {
        id: 'reports.year',
        label: 'reports.ready-made.year',
        description: 'reports.ready-made.year.description',
        area: 'year',
        scope: 'none',
        period: 'committee-year',
        breakdown: 'month',
        figures: ['core.performances-count', 'core.capacity-scheduled'],
        extraFigures: ['box-office.tickets-sold', 'box-office.net', 'bar.takings', 'membership.joiners', 'membership.holders'],
        chart: 'bar',
        ability: 'reports.report.view',
        order: 20,
      },
    ],
    // A merge moves a copy's rows to the survivor and marks the copy stale (rule P7).
    'core.merge-handler': [{ id: 'reports.person-rows', file: 'person-rows' }],
    // REP-28: erasure takes the person off schedules and pauses one left with nobody to send to.
    'core.erasure-handler': [{ id: 'reports.schedules', file: 'schedules' }],
    'core.health-check': [{ id: 'reports.schedules', file: 'schedules' }],
    'core.record-resolver': [{ id: 'reports.run', file: 'run' }, { id: 'reports.definition', file: 'definition' }, { id: 'reports.schedule', file: 'schedule' }],
    // REP-26: each report pinned to a post, in that post's handover pack for the year it hands over.
    'governance.handover-section': [{ id: 'reports.pinned', file: 'pinned' }],
  },
})
