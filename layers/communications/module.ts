// Communications (module `communications`): mailing lists, consent and notices (docs/specs/communications).
// This file grows with the build; it declares what the code so far uses.
import { z } from 'zod'
import { ability, defineAbilities, defineModule, defineRecords, defineSettings, event, job, point, setting, task } from '#kit'
import { tables } from './server/db/schema'
import { CAMPAIGN_KINDS } from './shared/codes'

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
    'consent.record-retention': setting.duration({ default: '6y', min: '1y', max: '10y', units: ['year'], change, audience: 'staff', onChange: 'confirm' }),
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
    // S8: each load writes a read audit entry; finding a person by name goes through identity's findAccounts.
    'subscriber.read': ability({ on: 'communications.list', audit: 'read', implies: ['list.read', 'core.account.find'] }),
    'subscriber.manage': ability({ on: 'communications.list', implies: ['subscriber.read'] }),
    'subscriber.export': ability({ on: 'communications.list', risk: 'privileged', fresh: true, audit: 'read', implies: ['subscriber.read'] }),
    'campaign.read': ability({ on: 'communications.campaign', audit: false }),
    // Part 6, "Scope": checked together with the audience source's own ability on its record.
    'notice.send': ability({ on: 'communications.campaign', implies: ['campaign.read'] }),
    'settings.manage': ability({}),
  }),

  tables,

  // The manage link in every confirmation, export and mailing: signed, stores nothing, good for two years (T2).
  signing: [{ purpose: 'communications.leave', rotateEvery: '90d', keepFor: '760d' }],

  tasks: {
    // Sign-ups never confirmed within communications.consent.confirm-window are forgotten (part 3).
    'communications.purge-expired': task({ dailyAt: '03:00' }),
    // Part 3: the five-minute task starts what is due; the sweep finishes, re-queues and copies results.
    'communications.start-due': task({ every: '5m' }),
    'communications.sweep-campaigns': task({ every: '5m' }),
  },

  jobs: {
    'communications.start-campaign': job({ payload: z.object({ campaignId: z.string() }), retries: 3 }),
    'communications.prepare-campaign': job({ payload: z.object({ campaignId: z.string(), cursor: z.string().nullable(), seen: z.number().int() }), retries: 5 }),
    'communications.hand-over': job({ payload: z.object({ campaignId: z.string(), tranche: z.number().int() }), retries: 5 }),
  },

  events: {
    announces: {
      'communications.campaign.scheduled': event({ version: 1, payload: z.object({ campaignId: z.string(), kind: z.enum(CAMPAIGN_KINDS), at: z.number() }), internal: false }),
      'communications.campaign.started': event({ version: 1, payload: z.object({ campaignId: z.string(), kind: z.enum(CAMPAIGN_KINDS), recipientsTotal: z.number() }), internal: false }),
      'communications.campaign.sent': event({ version: 1, payload: z.object({ campaignId: z.string(), kind: z.enum(CAMPAIGN_KINDS), handed: z.number() }), internal: false }),
      'communications.campaign.cancelled': event({ version: 1, payload: z.object({ campaignId: z.string(), kind: z.enum(CAMPAIGN_KINDS), handed: z.number() }), internal: false }),
    },
  },

  points: {
    // COM-19: a way of choosing people that another module understands (part 4).
    'communications.audience-source': point({ kind: 'code', contract: 'audience-source' }),
  },

  contributes: {
    'core.navigation': [
      { id: 'communications.mine', menu: 'account', group: 'account', to: '/account/mailing-lists', icon: 'i-lucide-mail', ability: 'signed-in', order: 41 },
      { id: 'communications.notices', menu: 'console', group: 'communications', section: 'everyday', to: '/console/communications/notices', match: '/console/communications/notices', icon: 'i-lucide-megaphone', ability: 'communications.campaign.read', order: 10 },
      { id: 'communications.lists', menu: 'console', group: 'communications', section: 'everyday', to: '/console/communications/lists', match: '/console/communications/lists', icon: 'i-lucide-mail', ability: 'communications.list.read', order: 20 },
    ],
    // S12: the person's own lists, a card on My account's overview.
    'core.account-section': [
      { id: 'communications.mine', target: 'account' as const, side: 'audience' as const, ability: 'signed-in', component: 'CommunicationsMyLists', order: 70, to: '/account/mailing-lists', icon: 'i-lucide-mail' },
    ],
    // The sources this module declares itself that rest on its own tables, core and identity (part 4).
    // COM-21: the notices about a production and its performances, and New notice filled in from there.
    'core.record-tab': [
      { id: 'communications.production-messages', record: 'core.production', ability: 'communications.campaign.read', component: 'CommunicationsProductionMessagesTab', order: 70 },
      { id: 'communications.performance-messages', record: 'core.performance', ability: 'communications.campaign.read', component: 'CommunicationsPerformanceMessagesTab', order: 70 },
    ],
    // Setting up Communications (part 5): a mailing list and its consent wording, not required.
    'core.setup-step': [{ id: 'communications.mailing-list', file: 'mailing-list' }],
    'core.quick-action': [{ id: 'communications.new-notice', to: '/console/communications/notices?new=1', icon: 'i-lucide-megaphone', ability: 'communications.notice.send', keywords: 'communications.quick-actions.new-notice.keywords', order: 40 }],
    // Notices scheduled or going out, on the console home of whoever may read them.
    'core.home-card': [{ id: 'communications.going-out', home: 'console', ability: 'communications.campaign.read', component: 'CommunicationsGoingOutCard', urgency: 'info', count: 'communications.going-out' }],
    'core.count': [{ id: 'communications.going-out', file: 'going-out' }],
    // The image block (part 3): public, since a mail client fetches it without signing in, and always described.
    'core.file-slot': [{ id: 'communications.campaign-image', owner: 'communications.campaign', ability: 'communications.notice.send', many: true, accepts: ['png' as const, 'jpeg' as const, 'webp' as const], limit: 'core.files.image-limit', access: 'public' as const, textClass: 'public' as const, clean: true }],
    // COM-23: notices that stopped moving, lists that cannot work as set up, confirmations not arriving.
    'core.health-check': [
      { id: 'communications.campaigns-stuck', file: 'campaigns-stuck' },
      { id: 'communications.lists', file: 'lists' },
      { id: 'communications.confirmations', file: 'confirmations' },
    ],
    // A notice still to go out about a performance being cancelled, rescheduled or moved.
    'core.change-impact': [{ id: 'communications.notices', file: 'notices' }],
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
    // N1: a campaign's words are read when core sends each message.
    'core.notification-content': [{ id: 'campaign', file: 'campaign' }],
    // The master switch for each side (part 3): off, no mailing on that side reaches the person.
    'core.notification-topic': [
      { id: 'communications.audience-mailings', side: 'audience' as const, order: 90 },
      { id: 'communications.member-mailings', side: 'members' as const, order: 90 },
      // Core has no staff topic yet, so the sender's "your notice has gone" has one of its own.
      { id: 'communications.campaign-results', side: 'members' as const, order: 91 },
    ],
    // Part 4, "Notification types": the messages about a subscription itself, so none can be switched off.
    'core.notification-type': [
      // COM-20: a notice. Transactional, so nothing mutes it; its words are the campaign's (N1).
      { id: 'communications.notice.audience', category: 'transactional' as const, side: 'audience' as const, channels: ['email' as const], lane: 'prompt' as const, variables: { campaign: 'text' as const }, content: 'campaign' },
      { id: 'communications.notice.member', category: 'transactional' as const, side: 'members' as const, channels: ['email' as const, 'inbox' as const], lane: 'prompt' as const, variables: { campaign: 'text' as const }, content: 'campaign' },
      // COM-13: to the person pressing the button only.
      { id: 'communications.campaign.test', category: 'transactional' as const, side: 'members' as const, channels: ['email' as const], lane: 'prompt' as const, variables: { campaign: 'text' as const }, content: 'campaign' },
      {
        id: 'communications.campaign.finished',
        category: 'optional' as const,
        side: 'members' as const,
        topic: 'communications.campaign-results',
        channels: ['inbox' as const, 'email' as const],
        lane: 'prompt' as const,
        link: '/console/communications/notices/{{ campaign }}',
        variables: { name: 'text' as const, count: 'text' as const, campaign: 'text' as const },
        wording: { 'en-GB': { subject: '{{ name }} has gone', body: 'Your notice **{{ name }}** has been handed over for {{ count }} people.', action: 'See how it went' } },
      },
      {
        id: 'communications.subscription.confirm',
        category: 'transactional' as const,
        side: 'audience' as const,
        channels: ['email' as const],
        lane: 'prompt' as const,
        // Either link acts for whoever holds it, so both are sealed.
        variables: { list: 'text' as const, link: 'sealed' as const, manage: 'sealed' as const },
        wording: {
          'en-GB': {
            subject: 'Please confirm: {{ list }} from {{ theatre }}',
            body: 'Someone, we hope you, asked for **{{ list }}** from {{ theatre }} to be sent to this address.\n\n[Yes, send it to me]({{ link }})\n\nIf it was not you, ignore this email and nothing more will be sent.\n\n[Manage what you get]({{ manage }})',
          },
        },
      }, {
      // A sign-up for a list the address is already on: told so, so the sign-up box answers the same either way.
        id: 'communications.subscription.already',
        category: 'transactional' as const,
        side: 'audience' as const,
        channels: ['email' as const],
        lane: 'prompt' as const,
        variables: { list: 'text' as const, manage: 'sealed' as const },
        wording: {
          'en-GB': {
            subject: 'You are already on {{ list }}',
            body: 'Someone asked for **{{ list }}** from {{ theatre }} to be sent to this address. It already is, so nothing has changed.\n\n[Manage what you get]({{ manage }})',
          },
        },
      }, {
      // A sign-up joined at once because double opt-in is off: told so, with the manage link it would otherwise never get.
        id: 'communications.subscription.joined',
        category: 'transactional' as const,
        side: 'audience' as const,
        channels: ['email' as const],
        lane: 'prompt' as const,
        variables: { list: 'text' as const, manage: 'sealed' as const },
        wording: {
          'en-GB': {
            subject: 'You are on {{ list }}',
            body: 'Someone, we hope you, asked for **{{ list }}** from {{ theatre }} to be sent to this address, so it will be from now on.\n\nIf it was not you, or you change your mind, you can leave at any time.\n\n[Manage what you get]({{ manage }})',
          },
        },
      }, {
      // "Email me a link to my lists" from the manage page: works once, for 24 hours.
        id: 'communications.subscription.preferences',
        category: 'transactional' as const,
        side: 'audience' as const,
        channels: ['email' as const],
        lane: 'prompt' as const,
        variables: { link: 'sealed' as const },
        wording: {
          'en-GB': {
            subject: 'Your mailing lists at {{ theatre }}',
            body: 'Here is the link you asked for. It shows the lists this address is on, and lets you join, leave or rejoin them.\n\n[See my lists]({{ link }})\n\nIt works once, for 24 hours. If you did not ask for it, you can ignore this email.',
          },
        },
      }],
  },
})
