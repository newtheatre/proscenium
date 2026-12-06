// Availability (module `availability`): a person's own word on when they are free, read by people
// who plan for them (docs/specs/availability). This file grows with the build; it declares what the
// code so far uses.
import { z } from 'zod'
import { ability, code, defineAbilities, defineModule, defineRecords, defineSettings, event, job, point, setting, task } from '#kit'
import { tables } from './server/db/schema'

const change = 'availability.settings.manage'

export default defineModule({
  id: 'availability',
  manifest: 1,
  // Find a time shows when the chosen rooms are taken (F5) and where people are committed elsewhere (F4).
  requires: ['occupancy', 'person-busy', 'calendar-feed'],
  // A meeting about a production shows on that production's schedule (M6); the rota shows levels (FH-48).
  uses: ['productions', 'front-of-house'],
  since: '0.1.0',
  stability: 'experimental',

  // Part 6. Every number is a proposed default for the workshops.
  settings: defineSettings('availability', {
    'grid.step': setting.choice({ default: '30', options: ['15', '30', '60'], change, audience: 'signed-in' }),
    'grid.day-starts': setting.time({ default: '09:00', min: '00:00', max: '12:00', change, audience: 'signed-in' }),
    'grid.day-ends': setting.time({ default: '23:00', min: '15:00', max: '23:59', change, audience: 'signed-in' }),
    'entry.unmarked-default': setting.choice({ default: 'unknown', options: ['unknown', 'free'], change, audience: 'staff' }),
    'entry.horizon': setting.duration({ default: '12mo', min: '1mo', max: '24mo', units: ['month'], change, audience: 'signed-in' }),
    'requests.default-due': setting.duration({ default: '7d', min: '1d', max: '60d', units: ['day'], change, audience: 'staff' }),
    'requests.first-reminder': setting.duration({ default: '3d', min: '0d', max: '14d', units: ['day'], change, audience: 'staff' }),
    'requests.second-reminder': setting.duration({ default: '1d', min: '0d', max: '7d', units: ['day'], change, audience: 'staff' }),
    'safeguarding.one-to-one': setting.boolean({ default: true, change, audience: 'staff' }),
    'polls.abandon-after': setting.duration({ default: '14d', min: '1d', max: '60d', units: ['day'], change, audience: 'staff' }),
    'import.ics': setting.boolean({ default: true, change, audience: 'staff', onChange: 'confirm' }),
    'import.google': setting.boolean({ default: true, change, audience: 'staff', onChange: 'confirm' }),
    'import.microsoft': setting.boolean({ default: true, change, audience: 'staff', onChange: 'confirm' }),
    'import.window': setting.duration({ default: '90d', min: '14d', max: '366d', units: ['day'], change, audience: 'staff' }),
    'import.refresh': setting.duration({ default: '1h', min: '15m', max: '24h', units: ['minute', 'hour'], change, audience: 'staff' }),
    'import.max-connections': setting.integer({ default: 3, min: 1, max: 5, change, audience: 'staff' }),
    'retention.past': setting.duration({ default: '90d', min: '0d', max: '730d', units: ['day'], change, audience: 'staff', onChange: 'confirm' }),
    'retention.history': setting.duration({ default: '12mo', min: '3mo', max: '36mo', units: ['month'], change, audience: 'staff', onChange: 'confirm' }),
  }),

  records: defineRecords('availability', {
    request: { table: 'availability_requests' },
    find: { table: 'availability_finds' },
    meeting: { table: 'availability_meetings' },
  }),

  abilities: defineAbilities('availability', {
    // Entering one's own needs only a sign-in (A1). Reaches every member's time, so it is audited
    // on read; it never shows a reason (A7).
    'find.anyone': ability({ risk: 'privileged', audit: 'read' }),
    // Find a time for groups one plans for; the group check does the real work (F1).
    'find.use': ability({}),
    'request.send': ability({}),
    // M1: arrange, move and cancel meetings for people one plans for.
    'meeting.arrange': ability({}),
    // A8: busy or maybe for a member of a group one plans for; the group check limits it.
    'entry.on-behalf': ability({}),
    'settings.manage': ability({ risk: 'privileged' }),
  }),

  tables,

  points: {
    // A kind of group whose members can be planned for: a production's team, a rehearsal unit.
    'availability.group': point({ kind: 'code', contract: 'group' }),
    // Something a found time can be turned into (S10): a rehearsal call, a training session.
    'availability.target': point({ kind: 'code', contract: 'target' }),
  },

  tasks: {
    // Joiners and leavers (R2, R6), lapsing (R5) and closing (R7), giving up stale polls (F8), and retention.
    'availability.sweep-requests': task({ dailyAt: '04:30' }),
    // Reminders before the due date (R3).
    'availability.send-reminders': task({ every: '1h' }),
    // I5: queues a refresh for each live connection due one, and drops a broken one's blocks after a week.
    'availability.calendar-sync': task({ every: '15m' }),
  },

  jobs: {
    // I5: one connection's refresh, on the bulk lane so a slow calendar never holds up the prompt one.
    'availability.refresh-calendar': job({ payload: z.object({ connectionId: z.string() }), retries: 1, lane: 'bulk' }),
    // I5: withdraws a Google consent after disconnecting or erasure, retried until Google answers.
    'availability.revoke-calendar': job({ payload: z.object({ provider: z.enum(['google', 'microsoft']), token: z.string() }), retries: 8, lane: 'bulk' }),
  },

  contributes: {
    // AV-24: the person's own availability and requests on a production's workspace, when Productions is on.
    'productions.workspace-tab': [{ id: 'availability.availability', ability: 'signed-in', component: 'AvailabilityWorkspaceTab', order: 40 }],
    'core.navigation': [
      { id: 'availability.mine', menu: 'members', to: '/members/availability', icon: 'i-lucide-calendar-check', order: 45, count: 'availability.asked' },
      // One entry for asking people when they are free: Find a time sends whoever may only send requests to them.
      { id: 'availability.find', menu: 'members', to: '/members/find-a-time', icon: 'i-lucide-calendar-search', ability: ['availability.find.use', 'availability.request.send'], order: 46 },
      { id: 'availability.requests', menu: 'members', to: '/members/find-a-time/requests', icon: 'i-lucide-send', ability: 'availability.request.send', order: 47, unlisted: true },
    ],
    // Requests waiting for the person's answer, on the members' home and as the menu's count.
    'core.count': [{ id: 'availability.asked', file: 'asked' }],
    'core.home-card': [{ id: 'availability.asked', home: 'members', ability: 'signed-in', component: 'AvailabilityAskedCard', urgency: 'today', count: 'availability.asked' }],
    // Stated busy time, so other modules warn about it (part 4).
    'core.person-busy': [{ id: 'availability' }],
    // FH-48: maybe, busy and unknown beside volunteers on the rota grid and in Add a person.
    'front-of-house.person-levels': [{ id: 'availability.levels', file: 'levels' }],
    'core.calendar-feed': [{ id: 'availability', file: 'meetings', from: ['availability_meetings.title', 'availability_meetings.place'] }],
    // Erasure: invitations to meetings still to come go; past ones stay as the tombstone.
    'core.erasure-handler': [{ id: 'availability', file: 'invitations' }, { id: 'availability.calendars', file: 'calendars' }],
    // AV-31: Google and Microsoft calendars, through Identity's calendar consent (ID-48).
    'core.calendar-consent': [{ id: 'availability.calendars', file: 'calendars' }],
    'core.merge-handler': [{ id: 'availability.settle-merge', file: 'settle' }],
    'productions.schedule-entry': [{ id: 'availability.meetings', file: 'meetings' }],
    'core.record-resolver': [{ id: 'availability.request', file: 'request' }, { id: 'availability.find', file: 'find' }, { id: 'availability.meeting', file: 'meeting' }],
    'core.notification-type': [{
      id: 'availability.request-opened',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/availability/requests',
      variables: { title: 'text' as const, period: 'text' as const, due: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Please check your availability: {{ title }}',
          body: 'You have been asked to check your availability for **{{ title }}**, {{ period }}, by {{ due }}. Mark the times you cannot do, then press "This is right".',
          action: 'Check my availability',
        },
      },
    }, {
      id: 'availability.entry-added-for-you',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/availability',
      variables: { planner: 'text' as const, period: 'text' as const, level: 'text' as const },
      wording: {
        'en-GB': {
          subject: '{{ planner }} marked you {{ level }}',
          body: '{{ planner }} marked you **{{ level }}** for {{ period }} on your availability. If that is wrong, you can change or remove it.',
          action: 'See my availability',
        },
      },
    }, {
      id: 'availability.request-reminder',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/availability/requests',
      variables: { title: 'text' as const, period: 'text' as const, due: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Reminder: please check your availability for {{ title }}',
          body: 'Please check your availability for **{{ title }}**, {{ period }}, by {{ due }}. Mark the times you cannot do, then press "This is right". If nothing has changed, pressing it is enough.',
          action: 'Check my availability',
        },
      },
    }, {
      id: 'availability.poll-asked',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/availability/polls/{{ poll }}',
      variables: { title: 'text' as const, organiser: 'text' as const, due: 'text' as const, poll: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'When can you make {{ title }}?',
          body: '{{ organiser }} is choosing a time for **{{ title }}**. Please say which of the times you can make by {{ due }}. Only they see your answers.',
          action: 'Answer the poll',
        },
      },
    }, {
      id: 'availability.poll-decided',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/availability/polls/{{ poll }}',
      variables: { title: 'text' as const, when: 'text' as const, poll: 'text' as const },
      wording: {
        'en-GB': {
          subject: '{{ title }}: {{ when }}',
          body: 'The time for **{{ title }}** has been chosen: **{{ when }}**.',
          action: 'See the poll',
        },
      },
    }, {
      id: 'availability.poll-abandoned',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/availability/polls/{{ poll }}',
      variables: { title: 'text' as const, poll: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'No time chosen for {{ title }}',
          body: 'The poll for **{{ title }}** has closed without a time being chosen. You do not need to do anything.',
          action: 'See the poll',
        },
      },
    }, {
      id: 'availability.poll-expired',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/find-a-time/{{ poll }}',
      variables: { title: 'text' as const, poll: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Your poll for {{ title }} has closed',
          body: 'Nobody chose a time for **{{ title }}**, so the poll has been given up and everyone asked has been told. You can start a new one from Find a time.',
          action: 'See the answers',
        },
      },
    }, {
      id: 'availability.meeting-invited',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/availability/meetings/{{ meeting }}',
      variables: { title: 'text' as const, when: 'text' as const, organiser: 'text' as const, meeting: 'text' as const },
      wording: {
        'en-GB': {
          subject: '{{ title }}: {{ when }}',
          body: '{{ organiser }} has arranged **{{ title }}** for {{ when }}. Please say whether you are going.',
          action: 'Answer',
        },
      },
    }, {
      id: 'availability.meeting-moved',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/availability/meetings/{{ meeting }}',
      variables: { title: 'text' as const, when: 'text' as const, meeting: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'New time for {{ title }}: {{ when }}',
          body: '**{{ title }}** has moved to {{ when }}. Please say again whether you are going.',
          action: 'Answer',
        },
      },
    }, {
      id: 'availability.meeting-changed',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/availability/meetings/{{ meeting }}',
      variables: { title: 'text' as const, when: 'text' as const, meeting: 'text' as const },
      wording: {
        'en-GB': {
          subject: '{{ title }} has changed',
          body: 'The details of **{{ title }}**, {{ when }}, have changed.',
          action: 'See the meeting',
        },
      },
    }, {
      id: 'availability.meeting-cancelled',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/availability/meetings/{{ meeting }}',
      variables: { title: 'text' as const, when: 'text' as const, meeting: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Cancelled: {{ title }}',
          body: '**{{ title }}**, {{ when }}, has been cancelled.',
          action: 'See the meeting',
        },
      },
    }, {
      id: 'availability.calendar-broken',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/availability/calendars',
      variables: { label: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'We cannot read your calendar "{{ label }}"',
          body: 'Your calendar **{{ label }}** has not answered three times in a row, so its busy times will stop updating. Check the address, or disconnect it and connect it again.',
          action: 'See your calendars',
        },
      },
    }, {
      id: 'availability.calendar-consent-lost',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/availability/calendars',
      variables: { label: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'We can no longer read your calendar "{{ label }}"',
          body: 'Permission to read your calendar **{{ label }}** has been withdrawn or has run out, so its busy times will stop updating. Connect it again to carry on.',
          action: 'See your calendars',
        },
      },
    }],
  },

  // Ids and dates only: no levels or reasons leave the module in an event (A6).
  events: {
    announces: {
      'availability.entry.updated': event({ version: 1, payload: z.object({ accountId: z.string(), from: code(), to: code() }), internal: true }),
      'availability.request.opened': event({ version: 1, payload: z.object({ requestId: z.string() }), internal: true }),
      'availability.request.closed': event({ version: 1, payload: z.object({ requestId: z.string() }), internal: true }),
      'availability.meeting.arranged': event({ version: 1, payload: z.object({ meetingId: z.string(), from: z.number(), to: z.number() }), internal: true }),
      'availability.meeting.moved': event({ version: 1, payload: z.object({ meetingId: z.string(), from: z.number(), to: z.number() }), internal: true }),
      'availability.meeting.cancelled': event({ version: 1, payload: z.object({ meetingId: z.string(), from: z.number(), to: z.number() }), internal: true }),
      'availability.poll.decided': event({ version: 1, payload: z.object({ findId: z.string(), from: z.number(), to: z.number() }), internal: true }),
    },
  },
})
