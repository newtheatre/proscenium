// Communications (module `communications`): mailing lists, consent and notices (docs/specs/communications).
// This file grows with the build; it declares what the code so far uses.
import { defineModule, point } from '#kit'

export default defineModule({
  id: 'communications',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',

  points: {
    // COM-19: a way of choosing people that another module understands (part 4).
    'communications.audience-source': point({ kind: 'code', contract: 'audience-source' }),
  },

  contributes: {
    // The four sources this module declares itself that rest on core and identity alone (part 4).
    'communications.audience-source': [
      { id: 'communications.production-team', file: 'production-team' },
      { id: 'communications.role-holders', file: 'role-holders' },
      { id: 'communications.ability-holders', file: 'ability-holders' },
      { id: 'communications.members', file: 'members' },
    ],
  },
})
