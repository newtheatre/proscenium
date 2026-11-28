// Productions (third round, spec 4; docs/specs/productions): the working side of a theatre's own show.
// The gate is the team: positions in core.department, team members credited in core, and the three facts
// that give leads and stage management their authority (PD-01 to PD-04). Later slices add to this file.
import { z } from 'zod'
import { ability, defineAbilities, defineFacts, defineModule, defineRecords, defineSettings, event, factDecl, setting } from '#kit'
import { tables } from './server/db/schema'

const change = 'productions.settings.manage'
const member = z.object({ teamMemberId: z.string(), productionId: z.string(), accountId: z.string(), positionId: z.string() })

export default defineModule({
  id: 'productions',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',
  switchable: true,

  // Part 6. Every number is a proposed default for the workshops.
  settings: defineSettings('productions', {
    'team.offer-credits': setting.boolean({ default: true, change, audience: 'staff' }),
  }),

  records: defineRecords('productions', {
    'team-member': { table: 'productions_team_members', parent: 'core.production', owner: 'account_id' },
    'position': { table: 'productions_positions' },
  }),

  // Part 6. Declared as the routes that need them land.
  abilities: defineAbilities('productions', {
    'team.view': ability({ on: 'core.production', audit: false }),
    'team.manage': ability({ on: 'core.production', implies: ['team.view', 'core.account.find'] }),
    'position.manage': ability({}),
    'settings.manage': ability({ risk: 'privileged' }),
  }),

  // Part 3: worked out from stored dates, so two screens cannot disagree; they grant by default (part 6).
  facts: defineFacts('productions', {
    'team-member': factDecl({ on: 'core.production', standing: true, defaults: ['productions.team.view'] }),
    'team-lead': factDecl({ on: 'core.production', standing: true, defaults: ['productions.team.manage'] }),
    'stage-management': factDecl({ on: 'core.production', standing: true, defaults: [] }),
  }),

  tables,

  events: {
    announces: {
      'productions.team-member.added': event({ version: 1, payload: member, internal: true }),
      'productions.team-member.left': event({ version: 1, payload: member, internal: true }),
    },
    listens: { 'core.module.enabled': 'positions' },
  },

  contributes: {
    'core.navigation': [
      { id: 'productions.positions', menu: 'console', group: 'programme', section: 'setup', to: '/console/programme/positions', match: '/console/programme/positions', icon: 'i-lucide-id-card', ability: 'productions.position.manage', order: 40 },
    ],
    'core.record-tab': [
      { id: 'productions.team', record: 'core.production', ability: 'productions.team.view', component: 'ProductionsTeamTab', order: 20 },
    ],
  },
})
