// Productions (third round, spec 4; docs/specs/productions): the working side of a theatre's own show.
// The gate is the team: positions in core.department, team members credited in core, and the three facts
// that give leads and stage management their authority (PD-01 to PD-04). Later slices add to this file.
import { z } from 'zod'
import { ability, defineAbilities, defineFacts, defineModule, defineRecords, defineSettings, event, factDecl, point, setting, task } from '#kit'
import { tables } from './server/db/schema'

const change = 'productions.settings.manage'
const member = z.object({ teamMemberId: z.string(), productionId: z.string(), accountId: z.string(), positionId: z.string() })

export default defineModule({
  id: 'productions',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',
  switchable: true,
  uses: ['box-office'],

  // Part 6. Every number is a proposed default for the workshops.
  settings: defineSettings('productions', {
    'team.offer-credits': setting.boolean({ default: true, change, audience: 'staff' }),
    'tasks.remind-before': setting.duration({ default: '3d', min: '0d', max: '30d', units: ['day'], change, audience: 'staff' }),
    'tasks.digest': setting.choice({ default: 'weekly', options: ['off', 'daily', 'weekly'], change, audience: 'staff' }),
    'tasks.digest-day': setting.choice({ default: 'monday', options: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'], change, audience: 'staff' }),
  }),

  records: defineRecords('productions', {
    'team-member': { table: 'productions_team_members', parent: 'core.production', owner: 'account_id' },
    'position': { table: 'productions_positions' },
    'template': { table: 'productions_templates' },
  }),

  // Part 6. Declared as the routes that need them land.
  abilities: defineAbilities('productions', {
    'team.view': ability({ on: 'core.production', audit: false }),
    'team.manage': ability({ on: 'core.production', implies: ['team.view', 'core.account.find'] }),
    'position.manage': ability({}),
    'task.view': ability({ on: 'core.production', audit: false }),
    'task.work': ability({ on: 'core.production', implies: ['task.view'] }),
    'task.manage': ability({ on: 'core.production', implies: ['task.view', 'task.work'] }),
    'template.manage': ability({}),
    'settings.manage': ability({ risk: 'privileged' }),
  }),

  // Part 3: worked out from stored dates, so two screens cannot disagree; they grant by default (part 6).
  facts: defineFacts('productions', {
    'team-member': factDecl({ on: 'core.production', standing: true, defaults: ['productions.team.view', 'productions.task.work'] }),
    'team-lead': factDecl({ on: 'core.production', standing: true, defaults: ['productions.team.manage', 'productions.task.manage'] }),
    'stage-management': factDecl({ on: 'core.production', standing: true, defaults: [] }),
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
  },

  events: {
    announces: {
      'productions.team-member.added': event({ version: 1, payload: member, internal: true }),
      'productions.team-member.left': event({ version: 1, payload: member, internal: true }),
    },
    listens: {
      'core.module.enabled': 'positions',
      'core.performance.scheduled': 'follow-performances',
      'core.performance.rescheduled': 'follow-performances',
      'core.performance.cancelled': 'follow-performances',
      'core.production.published': 'follow-production',
      'core.production.withdrawn': 'follow-production',
      'core.production.updated': 'follow-production',
      'box-office.performance.opened': 'follow-sales',
    },
  },

  contributes: {
    'core.navigation': [
      { id: 'productions.mine', menu: 'members', to: '/members/productions', match: '/members/productions', icon: 'i-lucide-drama', ability: 'productions.team.view', order: 35 },
      { id: 'productions.templates', menu: 'console', group: 'programme', section: 'setup', to: '/console/programme/templates', match: '/console/programme/templates', icon: 'i-lucide-list-checks', ability: 'productions.template.manage', order: 41 },
      { id: 'productions.positions', menu: 'console', group: 'programme', section: 'setup', to: '/console/programme/positions', match: '/console/programme/positions', icon: 'i-lucide-id-card', ability: 'productions.position.manage', order: 40 },
    ],
    'productions.schedule-entry': [{ id: 'performances', file: 'performances' }],
    'core.notification-type': [{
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
    }],
    'core.record-tab': [
      { id: 'productions.team', record: 'core.production', ability: 'productions.team.view', component: 'ProductionsTeamTab', order: 20 },
      { id: 'productions.tasks', record: 'core.production', ability: 'productions.task.view', component: 'ProductionsTasksTab', order: 21 },
    ],
  },
})
