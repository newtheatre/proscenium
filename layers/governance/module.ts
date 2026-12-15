// Governance (third round, spec 6; docs/specs/governance): who runs the theatre. The gate is bodies,
// posts and terms of office, and the two facts by which holding office brings authority (GV-01 to
// GV-04). The register, feedback, handover and meetings add to this file with their stories.
import { z } from 'zod'
import { ability, code, defineAbilities, defineFacts, defineModule, defineRecords, defineSettings, event, factDecl, point, setting, task } from '#kit'
import { tables } from './server/db/schema'
import { CAPACITIES, END_REASONS, FEEDBACK_KINDS, FEEDBACK_SHELLS, LISTING_DEFAULTS } from './shared/governance'

const change = 'governance.settings.manage'
const documentEvent = z.object({ documentId: z.string(), kind: code(), recordType: code().nullable(), recordId: z.string().nullable() })

export default defineModule({
  id: 'governance',
  manifest: 1,
  since: '0.1.0',
  stability: 'experimental',
  switchable: true,
  // Meetings write busy time and calendar events (C-66, C-70).
  requires: ['calendar-feed', 'person-busy'],
  uses: ['elections', 'availability', 'communications'],

  // Part 6. Every number is a proposed default for the workshops; settings land with their stories.
  settings: defineSettings('governance', {
    'committee.listing-default': setting.choice({ default: 'ask', options: [...LISTING_DEFAULTS], change, audience: 'staff' }),
    // GV-05.3: the public page says it may be out of date once a new committee year is this far in with no term of it recorded.
    // H1: how long before a term's last day (or a vacant post's year end) its handover pack opens.
    'handover.opens-before': setting.duration({ default: '6w', min: '1w', max: '6mo', units: ['week', 'month'], change, audience: 'staff' }),
    'handover.grace': setting.duration({ default: '1mo', min: '0d', max: '3mo', units: ['day', 'week', 'month'], change, audience: 'staff' }),
    'committee.out-of-date-notice': setting.boolean({ default: true, change, audience: 'staff' }),
    'documents.default-review': setting.duration({ default: '1y', min: '1mo', max: '5y', units: ['month', 'year'], change, audience: 'staff' }),
    'documents.due-warning': setting.duration({ default: '30d', min: '1d', max: '6mo', units: ['day', 'week', 'month'], change, audience: 'staff' }),
    'feedback.shells': setting.list({ of: 'choice', default: ['console', 'live'], options: [...FEEDBACK_SHELLS], change, audience: 'staff' }),
    'feedback.per-day': setting.integer({ default: 10, min: 1, max: 100, change, audience: 'staff' }),
    'feedback.keep-for': setting.duration({ default: '2y', min: '1mo', max: '7y', units: ['month', 'year'], change, audience: 'public', quotable: true, onChange: 'confirm' }),
    // M2: sending the agenda later than this before the start asks for a reason; GV-23.6: minutes unwritten after this show on health.
    'meetings.agenda-notice': setting.duration({ default: '7d', min: '0d', max: '1mo', units: ['day', 'week'], change, audience: 'staff' }),
    'meetings.minutes-due': setting.duration({ default: '14d', min: '1d', max: '3mo', units: ['day', 'week', 'month'], change, audience: 'staff' }),
    // X3: how long before an action's due date its owner is reminded.
    'actions.reminder': setting.duration({ default: '3d', min: '0d', max: '1mo', units: ['day', 'week'], change, audience: 'staff' }),
  }),

  records: defineRecords('governance', {
    'body': { table: 'governance_bodies' },
    'post': { table: 'governance_posts', parent: 'governance.body' },
    'term': { table: 'governance_terms', parent: 'governance.post', owner: 'account_id' },
    'document': { table: 'governance_documents' },
    'feedback': { table: 'governance_feedback', owner: 'reporter_id' },
    'handover-pack': { table: 'governance_handover_packs', parent: 'governance.post', owner: 'outgoing_account_id' },
    'meeting': { table: 'governance_meetings', parent: 'governance.body' },
    'action': { table: 'governance_actions', parent: 'governance.body', owner: 'owner_account_id' },
  }),

  // Part 6. No preset role (R-03): these map onto Identity's existing keys and onto the two facts.
  abilities: defineAbilities('governance', {
    'body.manage': ability({ grantAt: ['site'] }),
    'post.manage': ability({ on: 'governance.body', implies: ['term.view'] }),
    'term.view': ability({ on: 'governance.body', audit: false }),
    // Office confers authority, so recording or ending a term is privileged; the service refuses one's own (T3).
    'term.manage': ability({ on: 'governance.post', risk: 'privileged', implies: ['term.view', 'core.account.find'] }),
    'settings.manage': ability({ risk: 'privileged' }),
    // Part 6, the register. Owners reach their own documents through the owns-document fact (D2, D8).
    'document.view': ability({ on: 'governance.document', audit: false }),
    'document.upload': ability({ on: 'governance.document', implies: ['document.view'] }),
    'document.manage': ability({ grantAt: ['site'], implies: ['document.view', 'document.upload'] }),
    'document.sign-off': ability({ on: 'governance.document', implies: ['document.view'] }),
    'document.publish': ability({ on: 'governance.document', risk: 'privileged', implies: ['document.view'] }),
    // GV-11: reading every report is audited as a read and never asks for a fresh sign-in; moving one does.
    'feedback.triage': ability({ grantAt: ['site'], risk: 'privileged', audit: 'read' }),
    // GV-12 to GV-14: holders write their post's pack through the two facts; managers see every pack.
    'handover.write': ability({ on: 'governance.post' }),
    'handover.manage': ability({ grantAt: ['site'], implies: ['handover.write'] }),
    // GV-23: members of a body read its meetings; managers run them (NNT maps manage to the Secretary).
    'meeting.view': ability({ on: 'governance.body', audit: false }),
    'meeting.manage': ability({ on: 'governance.body', implies: ['meeting.view', 'core.account.find'] }),
    // GV-29.3: the person an action is given to may close it; a post's holders may through the service.
    'action.update': ability({ on: 'governance.action', owner: 'grants' }),
  }),

  // Part 3, "Authority". Both open the members' area and may be pinned to one body or one post.
  facts: defineFacts('governance', {
    'member-of': factDecl({ on: 'governance.body', standing: true, pin: true, defaults: ['governance.term.view', 'governance.document.view', 'governance.meeting.view'] }),
    'post-holder': factDecl({ on: 'governance.post', standing: true, pin: true, defaults: ['governance.handover.write'] }),
    // H5: the outgoing holder, from the pack opening to the grace period's end after their last day.
    'handing-over': factDecl({ on: 'governance.post', defaults: ['governance.handover.write'] }),
    // A document's owner: the person named, or whoever holds the owning post today.
    'owns-document': factDecl({ on: 'governance.document', defaults: ['governance.document.upload'] }),
    // GV-16: whoever may view the record a document is attached to reads it, as its Documents tab shows.
    'record-viewer': factDecl({ on: 'governance.document', defaults: ['governance.document.view'] }),
  }),

  points: {
    // Part 4: each module declares the kinds of document it keeps in the register.
    'governance.document-kind': point({
      kind: 'data',
      schema: z.object({
        id: z.string(),
        label: z.string(),
        attachesTo: z.string().optional(),
        // A duration setting's key, or null for a document never reviewed.
        reviewEvery: z.string().nullable(),
        signOffAbility: z.string().optional(),
        separateSigner: z.boolean().default(false),
        required: z.boolean().default(false),
        createAbility: z.string().optional(),
        mayBePublic: z.boolean().default(false),
        template: z.string().optional(),
      }).strict(),
    }),

    // Part 4: a module's part of a handover pack, such as last year's numbers.
    'governance.handover-section': point({ kind: 'code', contract: 'handover-section' }),
  },

  tables,

  // Payloads carry ids and codes; who holds office is asked through the facts' holders.
  events: {
    announces: {
      'governance.term.started': event({ version: 1, payload: z.object({ termId: z.string(), postId: z.string(), bodyId: z.string(), capacity: z.enum(CAPACITIES), startsOn: code() }), internal: true }),
      'governance.term.ended': event({ version: 1, payload: z.object({ termId: z.string(), postId: z.string(), endedOn: code(), reason: z.enum(END_REASONS) }), internal: true }),
      'governance.post.vacant': event({ version: 1, payload: z.object({ postId: z.string(), vacancies: z.number().int() }), internal: true }),
      'governance.document.filed': event({ version: 1, payload: documentEvent.extend({ versionId: z.string() }), internal: true }),
      'governance.document.signed-off': event({ version: 1, payload: documentEvent.extend({ versionId: z.string(), signedAt: z.number().int() }), internal: true }),
      // Announced by the daily task, so up to a day late: nothing may decide on them.
      'governance.document.review-due': event({ version: 1, payload: z.object({ documentId: z.string(), kind: code(), nextReviewOn: code() }), internal: true }),
      'governance.document.lapsed': event({ version: 1, payload: documentEvent, internal: true }),
      // F3: carries no words or path; a receiver reads the report through the API under feedback.triage.
      'governance.handover.ready': event({ version: 1, payload: z.object({ packId: z.string(), postId: z.string() }), internal: true }),
      'governance.handover.received': event({ version: 1, payload: z.object({ packId: z.string(), postId: z.string() }), internal: true }),
      // Webhook-eligible; none carries names, agenda words or action words.
      'governance.meeting.agenda-sent': event({ version: 1, payload: z.object({ meetingId: z.string(), bodyId: z.string(), startsAt: z.number().int() }), internal: false }),
      'governance.meeting.cancelled': event({ version: 1, payload: z.object({ meetingId: z.string(), bodyId: z.string() }), internal: false }),
      'governance.meeting.held': event({ version: 1, payload: z.object({ meetingId: z.string(), bodyId: z.string(), quorumMet: z.boolean().nullable() }), internal: false }),
      'governance.action.assigned': event({ version: 1, payload: z.object({ actionId: z.string(), bodyId: z.string(), dueOn: code().nullable() }), internal: false }),
      'governance.action.closed': event({ version: 1, payload: z.object({ actionId: z.string(), state: z.enum(['done', 'dropped']) }), internal: false }),
      'governance.minutes.approved': event({ version: 1, payload: z.object({ meetingId: z.string(), documentId: z.string() }), internal: false }),
      'governance.feedback.received': event({ version: 1, payload: z.object({ feedbackId: z.string(), kind: z.enum(FEEDBACK_KINDS), shell: z.enum(FEEDBACK_SHELLS), module: code().nullable() }), internal: false }),
    },
    // H3, H4: a term recorded for the year a pack hands over into makes its holder the incoming one.
    listens: { 'governance.term.started': 'incoming-term' },
  },

  tasks: {
    // D7, GV-09: tells owners as documents enter review due, a digest a day, and announces lapses once.
    'governance.document-reviews': task({ dailyAt: '07:00' }),
    // H1, H5: packs open before a term or year ends; packs still open at the end of the grace are made ready.
    'governance.open-handovers': task({ dailyAt: '06:00' }),
    // X3: reminders before due dates, and one overdue digest a person.
    'governance.action-reminders': task({ dailyAt: '08:00' }),
  },

  contributes: {
    // Availability (part 5): each body is a group of its holders, and a time found for one becomes its meeting.
    'availability.group': [{ id: 'governance.body', file: 'body' }],
    'availability.target': [{ id: 'governance.meeting', file: 'meeting' }],
    // GV-18: committee posts are what an election's seat contests fill.
    'elections.subject': [{ id: 'governance.post', file: 'post' }],
    'governance.handover-section': [
      { id: 'governance.documents', file: 'documents' },
      { id: 'governance.actions', file: 'actions' },
      { id: 'governance.terms', file: 'terms' },
    ],
    'governance.document-kind': [
      { id: 'governance.policy', label: 'governance.kinds.policy', reviewEvery: 'governance.documents.default-review', signOffAbility: 'governance.document.sign-off', separateSigner: true, required: false, mayBePublic: true },
      { id: 'governance.minutes', label: 'governance.kinds.minutes', attachesTo: 'governance.meeting', createAbility: 'governance.meeting.manage', reviewEvery: null, signOffAbility: 'governance.document.sign-off', separateSigner: false, required: false, mayBePublic: true },
      { id: 'governance.constitution', label: 'governance.kinds.constitution', reviewEvery: null, signOffAbility: 'governance.document.sign-off', separateSigner: true, required: false, mayBePublic: true },
      { id: 'governance.other', label: 'governance.kinds.other', reviewEvery: null, separateSigner: false, required: false, mayBePublic: false },
    ],
    'core.file-slot': [
      { id: 'governance.document-version', owner: 'governance.document', ability: 'governance.document.upload', many: true, accepts: ['pdf' as const, 'png' as const, 'jpeg' as const], limit: 'core.files.document-limit', access: 'record' as const, textClass: 'internal' as const, clean: true },
      // Part 5: files the outgoing holder leaves in a handover pack, read by whoever may open the pack.
      { id: 'governance.handover-attachment', owner: 'governance.handover-pack', ability: 'governance.handover.write', many: true, accepts: ['pdf' as const, 'png' as const, 'jpeg' as const, 'webp' as const], limit: 'core.files.document-limit', access: 'record' as const, textClass: 'internal' as const, clean: true },
    ],
    'core.file-access': [{ id: 'governance.document', file: 'document' }, { id: 'governance.handover-pack', file: 'handover-pack' }],
    'core.setup-step': [{ id: 'governance.bodies', file: 'bodies' }],
    'core.navigation-area': [{ id: 'governance.committee', group: 'governance', icon: 'i-lucide-landmark', order: 10 }, { id: 'governance.meetings', group: 'governance', icon: 'i-lucide-calendar-days', order: 22 }],
    'core.navigation': [
      { id: 'governance.committee', menu: 'console', area: 'governance.committee', group: 'governance', section: 'everyday', to: '/console/governance', match: '/console/governance', icon: 'i-lucide-landmark', ability: 'governance.term.view', order: 10 },
      { id: 'governance.documents', menu: 'console', group: 'governance', section: 'everyday', to: '/console/governance/documents', match: '/console/governance/documents', icon: 'i-lucide-file-text', ability: 'governance.document.view', order: 20 },
      { id: 'governance.meetings', menu: 'console', area: 'governance.meetings', group: 'governance', section: 'everyday', to: '/console/governance/meetings', match: '/console/governance/meetings', icon: 'i-lucide-calendar-days', ability: 'governance.meeting.view', order: 22 },
      { id: 'governance.actions', menu: 'console', area: 'governance.meetings', group: 'governance', section: 'everyday', to: '/console/governance/actions', icon: 'i-lucide-square-check-big', ability: 'governance.meeting.manage', order: 23 },
      { id: 'governance.handover', menu: 'console', group: 'governance', section: 'everyday', to: '/console/governance/handover', match: '/console/governance/handover', icon: 'i-lucide-package-open', ability: 'governance.handover.write', order: 25 },
      { id: 'governance.feedback', menu: 'console', area: 'governance.committee', group: 'governance', section: 'everyday', to: '/console/governance/feedback', match: '/console/governance/feedback', icon: 'i-lucide-message-square-warning', ability: 'governance.feedback.triage', order: 30 },
      { id: 'governance.mine', menu: 'account', group: 'theatre', to: '/account/posts', icon: 'i-lucide-landmark', ability: 'signed-in', order: 38, count: 'governance.mine', hideEmpty: true },
      { id: 'governance.my-meetings', menu: 'account', group: 'theatre', to: '/account/meetings', icon: 'i-lucide-calendar-days', ability: 'signed-in', order: 39, count: 'governance.my-meetings', hideEmpty: true },
      { id: 'governance.my-actions', menu: 'account', group: 'theatre', to: '/account/actions', icon: 'i-lucide-square-check-big', ability: 'signed-in', order: 40, count: 'governance.my-actions', hideEmpty: true },
    ],
    // GV-10: the feedback button, in the shells the theatre chose (console and live by default).
    'core.shell-tool': [{ id: 'governance.feedback', component: 'GovernanceFeedbackButton', shells: ['console', 'live', 'members'], shellsSetting: 'governance.feedback.shells' }],
    'core.public-component': [
      { id: 'committee', component: 'GovernanceCommittee', alias: 'committee', description: 'Who runs the theatre: every listed body with its posts in order, each post\'s address, and its holders named only with their agreement.' },
      { id: 'post', component: 'GovernancePost', alias: 'post', description: 'One post inline, by its key (of="treasurer"): who holds it (field="holder", the default), its name (field="name") or its address (field="address").' },
    ],
    'core.account-section': [
      { id: 'governance.mine', target: 'account' as const, side: 'members' as const, ability: 'signed-in', component: 'GovernanceMine', order: 38, to: '/account/posts', icon: 'i-lucide-landmark', count: 'governance.mine', hideEmpty: true },
      { id: 'governance.my-meetings', target: 'account' as const, side: 'members' as const, ability: 'signed-in', component: 'GovernanceMyMeetings', order: 39, to: '/account/meetings', icon: 'i-lucide-calendar-days', count: 'governance.my-meetings', hideEmpty: true },
      { id: 'governance.my-actions', target: 'account' as const, side: 'members' as const, ability: 'signed-in', component: 'GovernanceMyActions', order: 40, to: '/account/actions', icon: 'i-lucide-square-check-big', count: 'governance.my-actions', hideEmpty: true },
    ],
    'core.count': [
      { id: 'governance.mine', file: 'mine' }, { id: 'governance.my-meetings', file: 'my-meetings' }, { id: 'governance.my-actions', file: 'my-actions' }, { id: 'governance.committee-home', file: 'committee-home' },
      { id: 'governance.incoming-handover', file: 'incoming-handover' },
      { id: 'governance.my-handover', file: 'my-handover' }, { id: 'governance.documents-due', file: 'documents-due' }, { id: 'governance.feedback-waiting', file: 'feedback-waiting' },
      { id: 'governance.actions-overdue', file: 'actions-overdue' },
    ],
    // Members' home: the next meeting and open actions, and a pack to receive (the incoming holder may hold
    // nothing in the console). GV-20: a handover to write or receive, documents due, feedback for triagers;
    // GV-29: overdue actions for whoever runs the body's meetings.
    'core.home-card': [
      { id: 'governance.committee', home: 'members', ability: 'signed-in', component: 'GovernanceCommitteeHomeCard', urgency: 'info', count: 'governance.committee-home' },
      { id: 'governance.incoming-handover', home: 'members', ability: 'signed-in', component: 'GovernanceIncomingHandoverHomeCard', urgency: 'today', count: 'governance.incoming-handover' },
      { id: 'governance.handover', home: 'console', ability: 'governance.handover.write', component: 'GovernanceHandoverHomeCard', urgency: 'today', count: 'governance.my-handover' },
      { id: 'governance.documents-due', home: 'console', ability: 'governance.document.view', component: 'GovernanceDocumentsHomeCard', urgency: 'today', count: 'governance.documents-due' },
      { id: 'governance.actions-overdue', home: 'console', ability: 'governance.meeting.manage', component: 'GovernanceActionsHomeCard', urgency: 'today', count: 'governance.actions-overdue' },
      { id: 'governance.feedback', home: 'console', ability: 'governance.feedback.triage', component: 'GovernanceFeedbackHomeCard', urgency: 'info', count: 'governance.feedback-waiting' },
    ],
    'core.measure': ['documents-overdue', 'documents-lapsed', 'feedback-open', 'posts-vacant'].map(file => ({ id: `governance.${file}`, file })),
    'core.calendar-feed': [{ id: 'governance.meetings', file: 'meetings', from: ['governance_bodies.name', 'governance_meetings.kind', 'governance_meetings.place', 'core_spaces.name', 'core_venues.name'] }],
    'core.person-busy': [{ id: 'governance' }],
    // GV-19: a body's or a post's holders in office today, as an audience for Communications.
    'communications.audience-source': [{ id: 'governance.body-members', file: 'body-members' }, { id: 'governance.post-holders', file: 'post-holders' }],
    'core.health-check': ['minutes-unwritten', 'committee-out-of-date', 'posts-vacant', 'documents-lapsed', 'holders-unmet'].map(file => ({ id: `governance.${file}`, file })),
    // GV-15, GV-16: a production's documents of other modules' kinds, and its required ones on readiness.
    'core.record-tab': [{ id: 'governance.production-documents', record: 'core.production', ability: 'core.production.view', component: 'GovernanceProductionDocumentsTab', order: 50, within: 'paperwork' }],
    'core.record-check': [{ id: 'governance.production-documents', file: 'production-documents' }],
    'core.requirement': [{ id: 'governance.member-of', file: 'member-of' }, { id: 'governance.post-holder', file: 'post-holder' }],
    // A holder who has not yet said whether they are named publicly is asked on My account (GV-06.1).
    'core.account-notice': [{ id: 'governance.listing', file: 'listing' }],
    // Governance's lines of the privacy notice's "what we hold" table (/policies/privacy).
    'core.privacy-record': [
      { id: 'governance.listing', holds: 'The name, photo and short line about you shown with your role on the public committee page', why: 'So members and visitors know who runs the theatre', basis: 'Your agreement, which you can take back at any time', keptFor: 'While you hold the role and agree to be shown', order: 600 },
      { id: 'governance.feedback', holds: 'Bug reports and ideas you send from the site, with the page you were on and your browser', why: 'To find and fix what went wrong', basis: 'Our legitimate interests in keeping the site working', keptFor: 'governance.feedback.keep-for', order: 610 },
    ],
    'core.notification-type': [{
      id: 'governance.agenda-sent',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/account/meetings',
      variables: { title: 'text' as const, body: 'text' as const, agenda: 'text' as const, when: 'text' as const, where: 'text' as const, calendar: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Agenda: {{ title }}, {{ when }}',
          body: 'The {{ body }} meets on **{{ when }}**, in {{ where }}.\n\n{{ agenda }}\n\nIf you cannot come, send your apologies from Your meetings before it starts.\n\n[Add it to your calendar]({{ calendar }})',
          action: 'Open Your meetings',
        },
      },
    }, {
      id: 'governance.meeting-changed',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/account/meetings',
      variables: { title: 'text' as const, body: 'text' as const, changes: 'text' as const },
      wording: {
        'en-GB': {
          subject: '{{ title }} has changed',
          body: 'A meeting of the {{ body }} you were sent the agenda for has changed. {{ changes }}',
          action: 'Open Your meetings',
        },
      },
    }, {
      id: 'governance.meeting-cancelled',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/account/meetings',
      variables: { title: 'text' as const, body: 'text' as const, when: 'text' as const, reason: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Cancelled: {{ title }}, {{ when }}',
          body: 'The meeting of the {{ body }} on {{ when }} has been cancelled.\n\n{{ reason }}',
        },
      },
    }, {
      id: 'governance.action-assigned',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/account/actions',
      variables: { words: 'text' as const, body: 'text' as const, due: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'An action for you from the {{ body }}',
          body: 'The {{ body }} has given you an action, due {{ due }}:\n\n> {{ words }}\n\nMark it done from Your actions when it is.',
          action: 'Open Your actions',
        },
      },
    }, {
      id: 'governance.action-reminder',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/account/actions',
      variables: { words: 'text' as const, body: 'text' as const, due: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'An action is due by {{ due }}',
          body: 'Your action from the {{ body }} is due by {{ due }}:\n\n> {{ words }}',
          action: 'Open Your actions',
        },
      },
    }, {
      id: 'governance.actions-overdue',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/account/actions',
      variables: { actions: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Actions past their due date',
          body: 'These actions of yours are past their due date:\n\n{{ actions }}\n\nMark each done, or ask whoever runs the meetings to drop it or give it a new date.',
          action: 'Open Your actions',
        },
      },
    }, {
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
    }, {
      id: 'governance.document-review-due',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/console/governance/documents',
      variables: { documents: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Documents you own are due for review',
          body: 'These documents you look after at {{ theatre }} are due for review soon:\n\n{{ documents }}\n\nReview each one and upload a new version, or ask a signer to confirm it needs no change.',
          action: 'Open the register',
        },
      },
    }, {
      id: 'governance.document-lapsed',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/console/governance/documents/{{ document }}',
      variables: { title: 'text' as const, date: 'text' as const, document: 'text' as const },
      wording: {
        'en-GB': {
          subject: '{{ title }} has lapsed',
          body: '**{{ title }}** was due for review by {{ date }} and has not been signed off since, so it has lapsed.',
          action: 'Open the document',
        },
      },
    }, {
      id: 'governance.handover-opened',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/console/governance/handover/{{ pack }}',
      variables: { post: 'text' as const, pack: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Your handover pack for {{ post }} is open',
          body: 'Your term as **{{ post }}** ends soon, so its handover pack is open. Work through the checklist and write notes for whoever comes next, then mark it ready.',
          action: 'Open the pack',
        },
      },
    }, {
      id: 'governance.handover-ready',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      // Your posts, not the console: the incoming holder may not be in the console yet.
      link: '/account/posts/handover/{{ pack }}',
      variables: { post: 'text' as const, pack: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'The {{ post }} handover pack is ready for you',
          body: 'The handover pack for **{{ post }}** is ready: the checklist, notes from the last holder and what other parts of the system say about the post. Read it through and mark it received.',
          action: 'Open the pack',
        },
      },
    }, {
      id: 'governance.handover-received',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/console/governance/handover/{{ pack }}',
      variables: { post: 'text' as const, pack: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Your {{ post }} handover pack has been received',
          body: 'The incoming **{{ post }}** has received your handover pack. Thank you.',
          action: 'Open the pack',
        },
      },
    }],
    'core.record-resolver': [
      { id: 'governance.body', file: 'body' },
      { id: 'governance.post', file: 'post' },
      { id: 'governance.term', file: 'term' },
      { id: 'governance.document', file: 'document' },
      { id: 'governance.handover-pack', file: 'handover-pack' },
      { id: 'governance.meeting', file: 'meeting' },
      { id: 'governance.action', file: 'action' },
    ],
  },
})
