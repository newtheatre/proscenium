// Governance (third round, spec 6; docs/specs/governance): who runs the theatre. The gate is bodies,
// posts and terms of office, and the two facts by which holding office brings authority (GV-01 to
// GV-04). The register, feedback, handover and meetings add to this file with their stories.
import { z } from 'zod'
import { ability, code, defineAbilities, defineFacts, defineModule, defineRecords, defineSettings, event, factDecl, setting } from '#kit'
import { tables } from './server/db/schema'
import { CAPACITIES, END_REASONS, LISTING_DEFAULTS } from './shared/governance'

const change = 'governance.settings.manage'

export default defineModule({
  id: 'governance',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',
  switchable: true,

  // Part 6. Every number is a proposed default for the workshops; settings land with their stories.
  settings: defineSettings('governance', {
    'committee.listing-default': setting.choice({ default: 'ask', options: [...LISTING_DEFAULTS], change, audience: 'staff' }),
    // GV-05.3: the public page says it may be out of date once a new committee year is this far in with no term of it recorded.
    'handover.grace': setting.duration({ default: '1mo', min: '0d', max: '3mo', units: ['day', 'week', 'month'], change, audience: 'staff' }),
    'committee.out-of-date-notice': setting.boolean({ default: true, change, audience: 'staff' }),
  }),

  records: defineRecords('governance', {
    body: { table: 'governance_bodies' },
    post: { table: 'governance_posts', parent: 'governance.body' },
    term: { table: 'governance_terms', parent: 'governance.post', owner: 'account_id' },
  }),

  // Part 6. No preset role (R-03): these map onto Identity's existing keys and onto the two facts.
  abilities: defineAbilities('governance', {
    'body.manage': ability({ grantAt: ['site'] }),
    'post.manage': ability({ on: 'governance.body', implies: ['term.view'] }),
    'term.view': ability({ on: 'governance.body', audit: false }),
    // Office confers authority, so recording or ending a term is privileged; the service refuses one's own (T3).
    'term.manage': ability({ on: 'governance.post', risk: 'privileged', implies: ['term.view', 'core.account.find'] }),
    'settings.manage': ability({ risk: 'privileged' }),
  }),

  // Part 3, "Authority". Both open the members' area and may be pinned to one body or one post.
  facts: defineFacts('governance', {
    'member-of': factDecl({ on: 'governance.body', standing: true, pin: true, defaults: ['governance.term.view'] }),
    'post-holder': factDecl({ on: 'governance.post', standing: true, pin: true }),
  }),

  tables,

  // Payloads carry ids and codes; who holds office is asked through the facts' holders.
  events: {
    announces: {
      'governance.term.started': event({ version: 1, payload: z.object({ termId: z.string(), postId: z.string(), bodyId: z.string(), capacity: z.enum(CAPACITIES), startsOn: code() }), internal: true }),
      'governance.term.ended': event({ version: 1, payload: z.object({ termId: z.string(), postId: z.string(), endedOn: code(), reason: z.enum(END_REASONS) }), internal: true }),
      'governance.post.vacant': event({ version: 1, payload: z.object({ postId: z.string(), vacancies: z.number().int() }), internal: true }),
    },
  },

  contributes: {
    'core.navigation': [
      { id: 'governance.committee', menu: 'console', group: 'governance', section: 'everyday', to: '/console/governance', match: '/console/governance', icon: 'i-lucide-landmark', ability: 'governance.term.view', order: 10 },
      { id: 'governance.mine', menu: 'account', group: 'theatre', to: '/account/posts', icon: 'i-lucide-landmark', ability: 'signed-in', order: 38, count: 'governance.mine', hideEmpty: true },
    ],
    'core.public-component': [
      { id: 'committee', component: 'GovernanceCommittee', alias: 'committee', description: 'Who runs the theatre: every listed body with its posts in order, each post\'s address, and its holders named only with their agreement.' },
      { id: 'post', component: 'GovernancePost', alias: 'post', description: 'One post inline, by its key (of="treasurer"): who holds it (field="holder", the default), its name (field="name") or its address (field="address").' },
    ],
    'core.account-section': [
      { id: 'governance.mine', target: 'account' as const, side: 'members' as const, ability: 'signed-in', component: 'GovernanceMine', order: 38, to: '/account/posts', icon: 'i-lucide-landmark', count: 'governance.mine', hideEmpty: true },
    ],
    'core.count': [{ id: 'governance.mine', file: 'mine' }],
    // A holder who has not yet said whether they are named publicly is asked on My account (GV-06.1).
    'core.account-notice': [{ id: 'governance.listing', file: 'listing' }],
    'core.notification-type': [{
      id: 'governance.term-started',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      variables: { post: 'text' as const, body: 'text' as const, link: 'text' as const },
      link: '/account/posts',
      wording: {
        'en-GB': {
          subject: 'You hold the post of {{ post }}',
          body: '{{ theatre }} has recorded you as **{{ post }}** on the {{ body }}.\n\nYou can choose whether your name is shown on the public committee page, and how it is written.\n\n[See my posts]({{ link }})',
        },
      },
    }],
    'core.record-resolver': [
      { id: 'governance.body', file: 'body' },
      { id: 'governance.post', file: 'post' },
      { id: 'governance.term', file: 'term' },
    ],
  },
})
