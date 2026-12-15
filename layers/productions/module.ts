// Productions (third round, spec 4; docs/specs/productions): the working side of a theatre's own show.
// The gate is the team: positions in core.department, team members credited in core, and the three facts
// that give leads and stage management their authority (PD-01 to PD-04). Later slices add to this file.
import { z } from 'zod'
import { ability, code, defineAbilities, defineFacts, defineModule, defineRecords, defineSettings, event, factDecl, point, setting, task } from '#kit'
import { tables } from './server/db/schema'
import { FEE_KINDS, LICENCE_STATES } from './shared/rights'

const change = 'productions.settings.manage'
const member = z.object({ teamMemberId: z.string(), productionId: z.string(), accountId: z.string(), positionId: z.string() })

export default defineModule({
  id: 'productions',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',
  switchable: true,
  // Its team are groups Availability can plan for, when Availability is on (part 4); the licensing
  // return is a ready-made report when Reports is on (PD-26); a company's engagement shows the
  // production's tasks and show reports when Companies is on (PD-35); a proposal accepted on the
  // programme board settles the rights task when Programme planning is on (PD-50).
  uses: ['box-office', 'front-of-house', 'availability', 'governance', 'rehearsals', 'reports', 'companies', 'programme-planning'],

  // Part 6. Every number is a proposed default for the workshops.
  settings: defineSettings('productions', {
    'team.offer-credits': setting.boolean({ default: true, change, audience: 'staff' }),
    'team.contact-sheet': setting.boolean({ default: true, change, audience: 'staff' }),
    'rights.publish-without-licence': setting.choice({ default: 'warn', options: ['warn', 'refuse'], change, audience: 'staff' }),
    'rights.return-due-after': setting.duration({ default: '14d', min: '0d', max: '90d', units: ['day'], change, audience: 'staff' }),
    'tasks.remind-before': setting.duration({ default: '3d', min: '0d', max: '30d', units: ['day'], change, audience: 'staff' }),
    'tasks.digest': setting.choice({ default: 'weekly', options: ['off', 'daily', 'weekly'], change, audience: 'staff' }),
    'tasks.digest-day': setting.choice({ default: 'monday', options: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'], change, audience: 'staff' }),
    'reports.due-after': setting.duration({ default: '12h', min: '1h', max: '7d', units: ['hour', 'day'], change, audience: 'staff' }),
    'reports.auto-distribute': setting.boolean({ default: true, change, audience: 'staff' }),
    'reports.visible-to-team': setting.choice({ default: 'all-team', options: ['all-team', 'leads-and-stage-management'], change, audience: 'staff' }),
  }),

  records: defineRecords('productions', {
    'team-member': { table: 'productions_team_members', parent: 'core.production', owner: 'account_id' },
    'position': { table: 'productions_positions' },
    'template': { table: 'productions_templates' },
    'licence': { table: 'productions_licences', parent: 'core.production' },
    'rights-holder': { table: 'productions_rights_holders' },
    'show-report': { table: 'productions_show_reports', parent: 'core.performance' },
  }),

  // Part 6. Declared as the routes that need them land.
  abilities: defineAbilities('productions', {
    'team.view': ability({ on: 'core.production' }),
    'team.manage': ability({ on: 'core.production', implies: ['team.view', 'core.account.find'] }),
    'position.manage': ability({}),
    'task.view': ability({ on: 'core.production', audit: false }),
    'task.work': ability({ on: 'core.production', implies: ['task.view'] }),
    'task.manage': ability({ on: 'core.production', implies: ['task.view', 'task.work'] }),
    'template.manage': ability({}),
    'licence.view': ability({ on: 'core.production', audit: false }),
    'licence.manage': ability({ on: 'core.production', implies: ['licence.view'] }),
    'report.view': ability({ on: 'core.performance', audit: false }),
    'report.write': ability({ on: 'core.performance', implies: ['report.view'] }),
    'report.submit': ability({ on: 'core.performance', implies: ['report.write'] }),
    // Spec part 6: a safety decision, so strong and fresh; Governance asks for it to sign off this kind.
    'risk-assessment.sign-off': ability({ on: 'core.production', risk: 'privileged' }),
    'settings.manage': ability({ risk: 'privileged' }),
  }),

  // Part 3: worked out from stored dates, so two screens cannot disagree; they grant by default (part 6).
  facts: defineFacts('productions', {
    'team-member': factDecl({ on: 'core.production', standing: true, defaults: ['productions.team.view', 'productions.task.work', 'productions.report.view'] }),
    'team-lead': factDecl({ on: 'core.production', standing: true, defaults: ['productions.team.manage', 'productions.task.manage', 'productions.licence.view'] }),
    'stage-management': factDecl({ on: 'core.production', standing: true, defaults: ['productions.report.submit'] }),
  }),

  tables,

  points: {
    // PD-06: whatever another module dates on a production, merged into its schedule (part 4).
    'productions.schedule-entry': point({ kind: 'code', contract: 'schedule-entry' }),
    // PD-05: a tab another module adds to the members' workspace, after Productions' own.
    'productions.workspace-tab': point({
      kind: 'data',
      schema: z.object({ id: z.string(), ability: z.union([z.string(), z.array(z.string()).min(1)]), component: z.string(), order: z.number().int() }).strict(),
    }),
  },

  tasks: {
    // Part 3 "Remind" (PD-19): owners' reminders, and the leads' digest on the setting's days.
    'productions.remind-tasks': task({ dailyAt: '08:00' }),
    'productions.send-digest': task({ dailyAt: '08:00' }),
    // Part 3 "Estimate the royalty" (PD-26), after the show night rolls over.
    'productions.estimate-royalties': task({ dailyAt: '04:30' }),
    // Part 3 "Chase" (PD-33).
    'productions.chase-reports': task({ dailyAt: '10:00' }),
    // Part 3 "Keep the credit" (PD-09).
    'productions.restore-credits': task({ dailyAt: '04:45' }),
  },

  events: {
    announces: {
      'productions.team-member.added': event({ version: 1, payload: member, internal: true }),
      'productions.team-member.left': event({ version: 1, payload: member, internal: true }),
      'productions.licence.state-changed': event({ version: 1, payload: z.object({ licenceId: z.string(), productionId: z.string(), state: z.enum(LICENCE_STATES) }) }),
      'productions.licence.fee-due': event({ version: 1, internal: true, payload: z.object({ feeId: z.string(), licenceId: z.string(), productionId: z.string(), kind: z.enum(FEE_KINDS), amountMinor: z.number().int(), currency: z.enum(Intl.supportedValuesOf('currency') as [string, ...string[]]), dueOn: code(), estimated: z.boolean() }) }),
      'productions.show-report.submitted': event({ version: 1, payload: z.object({ reportId: z.string(), performanceId: z.string(), productionId: z.string() }) }),
      'productions.licence.fee-withdrawn': event({ version: 1, internal: true, payload: z.object({ feeId: z.string(), licenceId: z.string(), productionId: z.string() }) }),
    },
    listens: {
      'core.module.enabled': 'positions',
      'core.performance.scheduled': 'follow-performances',
      'core.performance.rescheduled': 'follow-performances',
      'core.performance.cancelled': 'follow-performances',
      'core.performance.moved': 'follow-performances',
      'productions.licence.state-changed': 'follow-licences',
      'core.production.published': 'follow-production',
      'core.production.withdrawn': 'follow-production',
      'core.production.updated': 'follow-production',
      'box-office.performance.opened': 'follow-sales',
      'front-of-house.timing.recorded': 'prefill-report',
      'productions.show-report.submitted': 'follow-reports',
      'governance.document.signed-off': 'follow-documents',
      'governance.document.lapsed': 'follow-documents',
      'rehearsals.call.published': 'follow-calls',
      'rehearsals.call.cancelled': 'follow-calls',
      // PD-50: a proposal that needs no rights settles the default template's rights task.
      'programme-planning.entry.accepted': 'follow-entries',
    },
  },

  contributes: {
    // Part 5: Governance keeps the documents; these are the kinds a production has.
    'governance.document-kind': [
      { id: 'productions.risk-assessment', label: 'productions.document-kinds.risk-assessment', attachesTo: 'core.production', reviewEvery: null, signOffAbility: 'productions.risk-assessment.sign-off', separateSigner: true, required: true, createAbility: 'productions.task.manage', mayBePublic: false },
      { id: 'productions.licence-agreement', label: 'productions.document-kinds.licence-agreement', attachesTo: 'core.production', reviewEvery: null, separateSigner: false, required: false, createAbility: 'productions.licence.manage', mayBePublic: false },
    ],
    // Part 6's presets; a theatre's own role of the same key is kept.
    'core.role-preset': [
      { id: 'productions.technical-manager', key: 'technical-manager', name: 'Technical manager', description: 'Keeps the positions and production templates, signs off risk assessments and reads show reports.', abilities: ['productions.position.manage', 'productions.template.manage', 'productions.risk-assessment.sign-off', 'productions.report.view'], opensMembersArea: true },
      // Granted on one production: who runs it without being on its team.
      { id: 'productions.production-lead', key: 'production-lead', name: 'Production lead', description: 'Runs a production: its team, tasks and licences, and reads its show reports.', abilities: ['productions.team.manage', 'productions.task.manage', 'productions.licence.manage', 'productions.report.view'], opensMembersArea: true },
      { id: 'productions.committee-member', key: 'committee-member', name: 'Committee member', description: 'Sees every production\'s team, tasks, licences and show reports.', abilities: ['productions.team.view', 'productions.task.view', 'productions.licence.view', 'productions.report.view'], opensMembersArea: true },
    ],
    'core.navigation': [
      { id: 'productions.mine', menu: 'members', to: '/members/productions', match: '/members/productions', icon: 'i-lucide-drama', ability: 'productions.team.view', order: 35 },
      { id: 'productions.templates', menu: 'admin', group: 'modules', to: '/admin/modules/productions/templates', match: '/admin/modules/productions/templates', icon: 'i-lucide-list-checks', ability: 'productions.template.manage', order: 41, settingsIn: ['core.productions'] },
      { id: 'productions.live-report', menu: 'live', to: '/live/show-report', match: '/live/show-report', icon: 'i-lucide-clipboard-pen', ability: 'productions.report.write', order: 14 },
      { id: 'productions.show-reports', menu: 'console', area: 'core.productions', group: 'programme', to: '/console/programme/show-reports', match: '/console/programme/show-reports', icon: 'i-lucide-clipboard-list', ability: 'productions.report.view', order: 37 },
      { id: 'productions.licences', menu: 'console', area: 'core.productions', group: 'programme', to: '/console/programme/licences', match: '/console/programme/licences', icon: 'i-lucide-scroll-text', ability: 'productions.licence.view', order: 36 },
      { id: 'productions.rights-holders', menu: 'admin', group: 'modules', to: '/admin/modules/productions/rights-holders', match: '/admin/modules/productions/rights-holders', icon: 'i-lucide-building-2', ability: 'productions.licence.manage', order: 42, settingsIn: ['core.productions'] },
      { id: 'productions.positions', menu: 'admin', group: 'modules', to: '/admin/modules/productions/positions', match: '/admin/modules/productions/positions', icon: 'i-lucide-id-card', ability: 'productions.position.manage', order: 40, settingsIn: ['core.productions'] },
    ],
    'productions.schedule-entry': [{ id: 'performances', file: 'performances' }, { id: 'materials', file: 'materials' }],
    'core.public-lines': [{ id: 'productions.billing', file: 'billing' }],
    'core.change-guard': [{ id: 'rights' }],
    // Part 5 and PD-25: what is late going back to a rights holder.
    'core.health-check': [{ id: 'productions.returns-overdue', file: 'returns-overdue' }, { id: 'productions.materials-overdue', file: 'materials-overdue' }],
    'core.practice-scenario': [{
      id: 'productions.show-report',
      version: 1,
      label: 'productions.practice.show-report',
      summary: 'productions.practice.show-report-summary',
      minutes: 10,
      needs: ['productions'],
      samples: ['core.tonight', 'productions.show-report'],
      start: '/live/show-report/{tonight}',
      routes: ['/live/show-report'],
      abilities: ['productions.report.submit'],
      tasks: [
        { id: 'timings', label: 'productions.practice.timings' },
        { id: 'submit', label: 'productions.practice.submit' },
      ],
    }],
    'core.practice-sample': [{ id: 'productions.show-report', file: 'show-report' }],
    'core.practice-check': [{ id: 'productions.show-report', file: 'show-report' }],
    'core.record-check': [
      { id: 'productions.rights-secured', file: 'rights-secured' },
      { id: 'productions.terms-fit', file: 'terms-fit' },
      { id: 'productions.stage-manager', file: 'stage-manager' },
      { id: 'productions.reports-submitted', file: 'reports-submitted' },
    ],
    // PD-34: the console's home cards, tonight's card, the palette's quick action and the list's columns.
    'core.count': [
      { id: 'productions.tasks-overdue', file: 'tasks-overdue' },
      { id: 'productions.reports-outstanding', file: 'reports-outstanding' },
      { id: 'productions.tonight-reports', file: 'tonight-reports' },
    ],
    'core.home-card': [
      { id: 'productions.tasks-overdue', home: 'console', ability: 'productions.task.view', component: 'ProductionsTasksOverdueCard', urgency: 'overdue', count: 'productions.tasks-overdue' },
      { id: 'productions.reports-outstanding', home: 'console', ability: 'productions.report.view', component: 'ProductionsReportsOutstandingCard', urgency: 'today', count: 'productions.reports-outstanding' },
      { id: 'productions.tonight-report', home: 'tonight', ability: 'productions.report.write', component: 'ProductionsTonightReportCard', urgency: 'today', count: 'productions.tonight-reports' },
    ],
    'core.quick-action': [{ id: 'productions.show-report', to: '/live/show-report', icon: 'i-lucide-clipboard-pen', ability: 'productions.report.write', keywords: 'productions.quick-actions.show-report.keywords', order: 30 }],
    'companies.engagement-panel': [{ id: 'productions.work', file: 'work' }],
    'core.measure': ['show-reports-submitted', 'show-reports-late', 'tasks-overdue', 'licences', 'royalty-due', 'licensed-figure'].map(file => ({ id: `productions.${file}`, file })),
    'reports.report': [{
      id: 'productions.licensing-return',
      label: 'productions.ready-made.licensing-return',
      description: 'productions.ready-made.licensing-return.description',
      area: 'money',
      scope: 'production',
      period: 'scope',
      breakdown: 'performance',
      figures: ['box-office.tickets-sold', 'productions.licensed-figure', 'productions.royalty-due'],
      ability: 'productions.licence.view',
      order: 50,
    }],
    'core.list-column': [
      { id: 'productions.rights', list: 'core.productions', ability: 'productions.licence.view', component: 'ProductionsRightsColumn', order: 10 },
      { id: 'productions.overdue', list: 'core.productions', ability: 'productions.task.view', component: 'ProductionsOverdueColumn', order: 11 },
      { id: 'productions.milestone', list: 'core.productions', ability: 'productions.task.view', component: 'ProductionsMilestoneColumn', order: 12 },
    ],
    'core.notification-type': [{
      id: 'productions.team.added',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/productions',
      variables: { production: 'text' as const, position: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'You are on the team for {{ production }}',
          body: 'You have been added to the team for {{ production }} as {{ position }}. The production\'s workspace has its tasks, schedule and team.',
          action: 'Open my productions',
        },
      },
    }, {
      id: 'productions.task.reminder',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/productions',
      variables: { list: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Production tasks due soon',
          body: 'These production tasks are yours and due soon:\n\n{{ list }}\n\nTick each one off in the production\'s workspace when it is done.',
          action: 'See my productions',
        },
      },
    }, {
      id: 'productions.licence.return-due',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/console/programme/licences',
      variables: { production: 'text' as const, when: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Royalty return due: {{ production }}',
          body: 'The royalty return for {{ production }} is due {{ when }}. Send it to the rights holder, then mark it sent on the production\'s licence.',
          action: 'Open licences',
        },
      },
    }, {
      id: 'productions.materials.due-back',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/console/programme/licences',
      variables: { list: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Hired materials due back',
          body: 'These hired scripts, scores and materials are due back soon:\n\n{{ list }}\n\nRecord each return on the production\'s licence once it is sent.',
          action: 'Open licences',
        },
      },
    }, {
      id: 'productions.task.digest',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/productions',
      variables: { list: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Your productions: overdue and coming tasks',
          body: 'Here is where the productions you lead stand:\n\n{{ list }}',
          action: 'See my productions',
        },
      },
    }, {
      id: 'productions.show-report.submitted',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/productions',
      variables: { production: 'text' as const, summary: 'text' as const, notes: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Show report: {{ production }}',
          body: 'The show report for {{ production }} is in.\n\n{{ summary }}\n\n{{ notes }}',
          action: 'Read the show report',
        },
      },
    }, {
      id: 'productions.show-report.chase',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/productions',
      variables: { production: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Show report still to submit: {{ production }}',
          body: 'The show report for a performance of {{ production }} has not been submitted yet. Write it up and submit it from the production\'s workspace.',
          action: 'Open my productions',
        },
      },
    }],
    'availability.group': [
      { id: 'productions.team', file: 'team' },
      { id: 'productions.department', file: 'department' },
      { id: 'productions.position', file: 'position' },
    ],
    'core.record-tab': [
      { id: 'productions.team', record: 'core.production', ability: 'productions.team.view', component: 'ProductionsPeopleTab', order: 20, replaces: 'credits' },
      { id: 'productions.tasks', record: 'core.production', ability: 'productions.task.view', component: 'ProductionsTasksTab', order: 21 },
      { id: 'productions.rights', record: 'core.production', ability: 'productions.licence.view', component: 'ProductionsRightsTab', order: 22, within: 'paperwork' },
      { id: 'productions.show-reports', record: 'core.production', ability: 'productions.report.view', component: 'ProductionsShowReportsTab', order: 23, within: 'paperwork' },
      { id: 'productions.show-report', record: 'core.performance', ability: 'productions.report.view', component: 'ProductionsShowReportTab', order: 20, within: 'reports' },
    ],
  },
})
