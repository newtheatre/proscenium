// Communications (module `communications`): mailing lists, consent and notices (docs/specs/communications).
// This file grows with the build; it declares what the code so far uses.
import { ability, defineAbilities, defineModule, defineRecords, defineSettings, point, setting } from '#kit'
import { tables } from './server/db/schema'

const change = 'communications.settings.manage'

export default defineModule({
  id: 'communications',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',

  // Part 6. Every number is a proposed default for the workshops; mailing-only settings come later.
  settings: defineSettings('communications', {
    'consent.double-opt-in': setting.boolean({ default: true, change, audience: 'staff', onChange: 'confirm' }),
    'consent.confirm-window': setting.duration({ default: '7d', min: '1d', max: '30d', units: ['day'], change, audience: 'public' }),
    'campaigns.recipient-retention': setting.duration({ default: '13mo', min: '1mo', max: '36mo', units: ['month'], change, audience: 'staff', onChange: 'confirm' }),
    'engine.tranche-size': setting.integer({ default: 50, min: 10, max: 90, change, audience: 'staff' }),
    'engine.stuck-after': setting.duration({ default: '30m', min: '10m', max: '6h', units: ['minute', 'hour'], change, audience: 'staff' }),
    'engine.results-after': setting.duration({ default: '72h', min: '1h', max: '14d', units: ['hour', 'day'], change, audience: 'staff' }),
  }),

  records: defineRecords('communications', {
    list: { table: 'communications_lists' },
    campaign: { table: 'communications_campaigns', parent: 'communications.list' },
  }),

  abilities: defineAbilities('communications', {
    'list.read': ability({ on: 'communications.list', audit: false }),
    'list.manage': ability({ on: 'communications.list', implies: ['list.read'] }),
    'settings.manage': ability({}),
  }),

  tables,

  points: {
    // COM-19: a way of choosing people that another module understands (part 4).
    'communications.audience-source': point({ kind: 'code', contract: 'audience-source' }),
  },

  contributes: {
    'core.navigation': [
      { id: 'communications.lists', menu: 'console', group: 'communications', section: 'everyday', to: '/console/communications/lists', match: '/console/communications/lists', icon: 'i-lucide-mail', ability: 'communications.list.read', order: 20 },
    ],
    // The sources this module declares itself that rest on its own tables, core and identity (part 4).
    'communications.audience-source': [
      { id: 'communications.list-subscribers', file: 'list-subscribers' },
      { id: 'communications.production-team', file: 'production-team' },
      { id: 'communications.role-holders', file: 'role-holders' },
      { id: 'communications.ability-holders', file: 'ability-holders' },
      { id: 'communications.members', file: 'members' },
    ],
    // R-34: where both accounts are on a list, the stricter row stays and the other is set aside, before the move.
    'core.merge-handler': [{ id: 'communications.settle-subscriptions', file: 'settle' }],
    // Email-subject rows for every address verified on the account (part 2, "When a person is erased").
    'core.erasure-handler': [{ id: 'communications', file: 'addresses' }],
    'core.record-resolver': [{ id: 'communications.list', file: 'list' }, { id: 'communications.campaign', file: 'campaign' }],
  },
})
