// Room bookings (module `spaces`): booking rooms and shared resources, with rules, clashes and
// approval (docs/specs/spaces-and-room-booking). A person reads "Room bookings" everywhere; only the
// module id and the addresses say spaces. This file grows with the build; it declares what the code
// so far uses.
import { z } from 'zod'
import { ability, code, defineAbilities, defineModule, defineRecords, defineSettings, event, job, point, setting, task } from '#kit'
import { tables } from './server/db/schema'

const change = 'spaces.settings.manage'
const booking = { bookingId: z.string(), bookableId: z.string() }
const times = { startsAt: z.number().int(), endsAt: z.number().int(), seriesId: z.string().nullable() }

export default defineModule({
  id: 'spaces',
  manifest: 1,
  since: '0.5.0',
  stability: 'experimental',
  uses: ['forms', 'inventory', 'companies', 'reports'],
  requires: ['occupancy'],

  // Part 6. Every setting holds one value for the whole theatre; a value that varies by purpose or
  // by bookable is a column on that record that falls back to the setting.
  settings: defineSettings('spaces', {
    'bookings.slot-size': setting.choice({ default: '15', options: ['5', '10', '15', '30', '60'], change, audience: 'signed-in' }),
    'bookings.max-length': setting.duration({ default: '4h', min: '15m', max: '24h', change, audience: 'signed-in' }),
    'bookings.max-ahead': setting.duration({ default: '60d', min: '1d', max: '730d', units: ['week', 'day'], change, audience: 'signed-in' }),
    'bookings.min-notice': setting.duration({ default: '0m', min: '0m', max: '14d', change, audience: 'signed-in' }),
    'bookings.cancel-notice': setting.duration({ default: '24h', min: '0m', max: '14d', change, audience: 'signed-in' }),
    // Shortening it lets the next retention sweep remove bookings that would have been kept.
    'bookings.keep-for': setting.duration({ default: '2y', min: '90d', max: '7y', units: ['year', 'month', 'week', 'day'], change, audience: 'staff', onChange: 'confirm' }),
    'series.max-occurrences': setting.integer({ default: 52, min: 2, max: 104, change, audience: 'signed-in' }),
    'requests.remind-after': setting.duration({ default: '48h', min: '1h', max: '14d', change, audience: 'staff' }),
    'bumping.enabled': setting.boolean({ default: true, change, audience: 'signed-in' }),
    'bumping.notice': setting.duration({ default: '48h', min: '0m', max: '30d', change, audience: 'signed-in' }),
    'bumping.contact': setting.text({ unset: true, maxLength: 120, change, audience: 'signed-in' }),
    'calendar.show-details': setting.choice({ default: 'purpose', options: ['full', 'purpose', 'busy'], change, audience: 'signed-in' }),
    'calendar.day-starts': setting.time({ default: '08:00', min: '00:00', max: '12:00', change, audience: 'signed-in' }),
    'calendar.day-ends': setting.time({ default: '23:00', min: '12:00', max: '23:59', change, audience: 'signed-in' }),
    'calendar.week-starts': setting.choice({ default: 'monday', options: ['monday', 'sunday'], change, audience: 'signed-in' }),
    'reminders.before': setting.duration({ default: '24h', min: '0m', max: '7d', change, audience: 'signed-in' }),
    'no-show.window': setting.duration({ default: '14d', min: '1d', max: '90d', units: ['week', 'day'], change, audience: 'staff' }),
  }),

  // A grant on a venue reaches its spaces, their bookables and their bookings. A resource's
  // bookable has no parent, so it is reached by a site-wide grant or one on the resource itself.
  records: defineRecords('spaces', {
    bookable: { table: 'spaces_bookables', parent: 'core.space' },
    booking: { table: 'spaces_bookings', parent: 'spaces.bookable', owner: 'booked_for' },
    purpose: { table: 'spaces_purposes' },
  }),

  abilities: defineAbilities('spaces', {
    // Each ability is declared with the first route that needs it (spec part 6).
    // Seeing a bookable's calendar is not audited; it is shaped by rule K2.
    'calendar.view': ability({ on: 'spaces.bookable', audit: false }),
    'booking.request': ability({ on: 'spaces.bookable', implies: ['calendar.view'] }),
    // A booker always sees their own booking, with its notes.
    'booking.view': ability({ on: 'spaces.booking', owner: 'grants', audit: 'read', implies: ['calendar.view', 'core.account.find'] }),
    // Nobody decides a booking that is for them, whatever their role (A2).
    'booking.decide': ability({ on: 'spaces.booking', owner: 'refuses', implies: ['booking.view'] }),
    'booking.manage': ability({ on: 'spaces.booking', implies: ['booking.view', 'booking.request'] }),
    // Sets aside the limits, hours and requirements everyone else is held to, with a reason (P10).
    'booking.override': ability({ on: 'spaces.bookable', risk: 'privileged', implies: ['booking.manage'] }),
    'bookable.manage': ability({ on: 'spaces.bookable', implies: ['calendar.view'] }),
    'purpose.manage': ability({}),
    'settings.manage': ability({ risk: 'privileged' }),
    'report.view': ability({ audit: false }),
  }),

  points: {
    // SP-50: another module's records bookable as resources.
    'spaces.resource-origin': point({ kind: 'code', contract: 'resource-origin' }),
    // What another module holds a booking for, such as a company's hire: shown on the booking, warned before it changes.
    'spaces.booking-link': point({ kind: 'code', contract: 'booking-link' }),
  },

  tables,

  tasks: {
    // Confirmed past its end becomes Completed; Requested past its start becomes Expired.
    'spaces.sweep-bookings': task({ every: '15m' }),
    'spaces.send-reminders': task({ every: '15m' }),
    // One message a day to each approver with requests waiting longer than requests.remind-after.
    'spaces.remind-approvers': task({ dailyAt: '09:00' }),
  },

  contributes: {
    // REP-24: time open, time booked and room use for Reports, and its ready-made Room use report.
    'core.measure': ['time-open', 'time-booked', 'room-use'].map(file => ({ id: `spaces.${file}`, file })),
    'reports.report': [{
      id: 'spaces.room-use',
      label: 'spaces.ready-made.room-use',
      description: 'spaces.ready-made.room-use.description',
      area: 'spaces',
      scope: 'none',
      period: 'last-month',
      breakdown: 'space',
      figures: ['spaces.time-open', 'spaces.time-booked', 'core.minutes-performing', 'spaces.room-use'],
      chart: 'bar',
      ability: 'spaces.report.view',
      order: 10,
    }],
    // CO-14: the room bookings a hire engagement is for.
    'companies.hire-source': [{ id: 'spaces.bookings', file: 'bookings' }],
    // Set-up screens are Admin tabs of the module, reached from the console through the cog.
    'core.navigation': [
      { id: 'spaces.bookables', menu: 'admin', group: 'modules', to: '/admin/modules/spaces/bookables', icon: 'i-lucide-door-open', ability: 'spaces.bookable.manage', order: 60 },
      { id: 'spaces.calendar', menu: 'members', to: '/members/spaces', icon: 'i-lucide-calendar-range', ability: 'spaces.calendar.view', order: 40 },
      { id: 'spaces.requests', menu: 'console', group: 'spaces', section: 'everyday', to: '/console/spaces/requests', icon: 'i-lucide-inbox', ability: 'spaces.booking.decide', order: 10, count: 'spaces.requests-waiting' },
      // A booking's console page, for approvers and staff who are not members; the API checks the booking itself.
      { id: 'spaces.booking-page', menu: 'console', group: 'spaces', section: 'everyday', to: '/console/spaces/requests', match: '/console/spaces/bookings', icon: 'i-lucide-calendar-check', ability: ['spaces.booking.view', 'spaces.booking.decide'], unlisted: true },
      { id: 'spaces.purposes', menu: 'admin', group: 'modules', to: '/admin/modules/spaces/purposes', icon: 'i-lucide-list-ordered', ability: 'spaces.purpose.manage', order: 70 },
    ],
    // Optional (05-interface, ruling 17): a theatre may switch Spaces on and book nothing yet.
    'core.setup-step': [{ id: 'spaces.bookables', file: 'bookables' }, { id: 'spaces.purposes', file: 'purposes' }],
    'core.notification-topic': [{ id: 'spaces.reminders', side: 'members' as const, order: 70 }],
    'core.notification-type': [{
      id: 'spaces.booking-reminder',
      category: 'optional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      topic: 'spaces.reminders',
      link: '/members/spaces/bookings',
      variables: { room: 'text' as const, date: 'text' as const, when: 'text' as const, title: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Your room booking: {{ room }}, {{ date }}',
          body: 'A reminder that you have **{{ room }}** booked on {{ date }}, {{ when }}, for {{ title }}.\n\nIf you no longer need it, please cancel it so someone else can use the room.',
          action: 'See my bookings',
        },
      },
    }, {
      id: 'spaces.booking-cancelled',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/spaces/bookings',
      variables: { room: 'text' as const, date: 'text' as const, when: 'text' as const, title: 'text' as const, note: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Your room booking is cancelled: {{ room }}, {{ date }}',
          body: 'Your booking of **{{ room }}** on {{ date }}, {{ when }}, for {{ title }}, has been cancelled by the theatre.\n\n{{ note }}',
          action: 'Book again',
        },
      },
    }, {
      id: 'spaces.booking-bumped',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      // B4: Book again opens the request form filled from the booking moved aside, with no time.
      link: '/members/spaces/book?again={{ booking }}',
      variables: { room: 'text' as const, date: 'text' as const, when: 'text' as const, title: 'text' as const, note: 'text' as const, contact: 'text' as const, booking: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Your room booking has been moved aside: {{ room }}, {{ date }}',
          body: 'Your booking of **{{ room }}** on {{ date }}, {{ when }}, for {{ title }}, can no longer go ahead. {{ note }}\n\nIf you need to talk about it, contact {{ contact }}. You can book another time straight away.',
          action: 'Book again',
        },
      },
    }, {
      id: 'spaces.request-confirmed',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/spaces/bookings/{{ booking }}',
      variables: { room: 'text' as const, date: 'text' as const, when: 'text' as const, title: 'text' as const, note: 'text' as const, booking: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Your room request is confirmed: {{ room }}, {{ date }}',
          body: 'Your request for **{{ room }}** on {{ date }}, {{ when }}, for {{ title }}, has been confirmed.\n\n{{ note }}',
          action: 'See the booking',
        },
      },
    }, {
      id: 'spaces.request-declined',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/spaces/book',
      variables: { room: 'text' as const, date: 'text' as const, when: 'text' as const, title: 'text' as const, note: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Your room request is declined: {{ room }}, {{ date }}',
          body: 'Your request for **{{ room }}** on {{ date }}, {{ when }}, for {{ title }}, has been declined.\n\n{{ note }}',
          action: 'Book another time',
        },
      },
    }, {
      id: 'spaces.request-expired',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/spaces/book',
      variables: { room: 'text' as const, date: 'text' as const, when: 'text' as const, title: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Your room request was not decided in time: {{ room }}, {{ date }}',
          body: 'Nobody decided your request for **{{ room }}** on {{ date }}, {{ when }}, for {{ title }}, before it was due to start, so it has lapsed.\n\nPlease make other plans, or book another time.',
          action: 'Book a room',
        },
      },
    }, {
      id: 'spaces.request-withdrawn',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/members/spaces/book',
      variables: { room: 'text' as const, date: 'text' as const, when: 'text' as const, title: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Your room request has been withdrawn: {{ room }}, {{ date }}',
          body: 'Your request for **{{ room }}** on {{ date }}, {{ when }}, for {{ title }}, has been withdrawn, because your account no longer has a place on the members\' side.\n\nIf you think this is a mistake, please contact the theatre.',
          action: 'Book a room',
        },
      },
    }, {
      id: 'spaces.request-new',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      // The booking's own page in the console, where it can be decided by an approver who is not a member.
      link: '/console/spaces/bookings/{{ booking }}',
      variables: { room: 'text' as const, date: 'text' as const, when: 'text' as const, title: 'text' as const, booking: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'A room request to decide: {{ room }}, {{ date }}',
          body: 'Someone has asked for **{{ room }}** on {{ date }}, {{ when }}, for {{ title }}. It needs a decision before it starts.',
          action: 'Decide',
        },
      },
    }, {
      id: 'spaces.requests-waiting',
      category: 'transactional' as const,
      side: 'members' as const,
      channels: ['email' as const, 'inbox' as const],
      link: '/console/spaces/requests',
      variables: { count: 'text' as const },
      wording: {
        'en-GB': {
          subject: 'Room requests are waiting for a decision',
          body: '{{ count }} room booking requests you may decide have been waiting a while. Each one lapses if it is not decided before it starts.',
          action: 'Decide',
        },
      },
    }],
    'core.count': [{ id: 'spaces.requests-waiting', file: 'requests-waiting' }],
    'core.home-card': [{ id: 'spaces.requests', home: 'console', ability: 'spaces.booking.decide', component: 'SpacesRequestsCard', urgency: 'today', count: 'spaces.requests-waiting' }],
    'core.health-check': [{ id: 'spaces.no-approver', file: 'no-approver' }],
    'core.space-busy': [{ id: 'spaces.room-bookings', file: 'room-bookings' }],
    'core.erasure-handler': [{ id: 'spaces.bookings', file: 'bookings' }],
    'core.change-impact': [{ id: 'spaces.room-bookings', file: 'room-bookings' }],
    // Bookable kit (SP-51, SP-52): no loan of an item over its confirmed bookings, and the item page's line.
    'inventory.diary': [{ id: 'spaces.bookings', file: 'bookings' }],
    'core.record-check': [{ id: 'spaces.inventory-item', file: 'inventory-item' }],
    // The room manager and read-only oversight of part 6's presets; a theatre's own role of the same key is kept.
    'core.role-preset': [
      { id: 'spaces.technical-manager', key: 'technical-manager', name: 'Technical manager', description: 'Looks after the rooms: sets them up, decides booking requests and manages anyone\'s booking.', abilities: ['spaces.booking.view', 'spaces.booking.decide', 'spaces.booking.manage', 'spaces.bookable.manage', 'spaces.report.view'], opensMembersArea: true },
      { id: 'spaces.committee-member', key: 'committee-member', name: 'Committee member', description: 'Sees every room booking in full, and how much the rooms are used.', abilities: ['spaces.booking.view', 'spaces.report.view'], opensMembersArea: true },
    ],
    'core.record-resolver': [
      { id: 'spaces.bookable', file: 'bookable' },
      { id: 'spaces.booking', file: 'booking' },
      { id: 'spaces.purpose', file: 'purpose' },
    ],
  },

  // Payloads carry ids and times, never names or free text. A series announces one event per
  // occurrence, so a listener never needs to know series exist.
  events: {
    announces: {
      'spaces.booking.requested': event({ version: 1, payload: z.object({ ...booking, ...times }), internal: true }),
      'spaces.booking.confirmed': event({ version: 1, payload: z.object({ ...booking, ...times, decided: z.boolean() }), internal: true }),
      'spaces.booking.declined': event({ version: 1, payload: z.object(booking), internal: true }),
      'spaces.booking.withdrawn': event({ version: 1, payload: z.object(booking), internal: true }),
      'spaces.booking.expired': event({ version: 1, payload: z.object(booking), internal: true }),
      'spaces.booking.changed': event({ version: 1, payload: z.object({ ...booking, oldBookableId: z.string(), oldStartsAt: z.number().int(), oldEndsAt: z.number().int(), startsAt: z.number().int(), endsAt: z.number().int() }), internal: true }),
      'spaces.booking.cancelled': event({ version: 1, payload: z.object({ ...booking, reason: code(), late: z.boolean() }), internal: true }),
      'spaces.booking.bumped': event({ version: 1, payload: z.object({ ...booking, reason: code(), bumpedById: z.string().nullable() }), internal: true }),
      'spaces.booking.completed': event({ version: 1, payload: z.object(booking), internal: true }),
      'spaces.booking.no-show': event({ version: 1, payload: z.object({ ...booking, set: z.boolean() }), internal: true }),
      'spaces.bookable.created': event({ version: 1, payload: z.object({ bookableId: z.string() }), internal: true }),
      'spaces.bookable.paused': event({ version: 1, payload: z.object({ bookableId: z.string() }), internal: true }),
      'spaces.bookable.archived': event({ version: 1, payload: z.object({ bookableId: z.string() }), internal: true }),
    },
    listens: {
      // B4: kit out of service or missing pauses its bookable, disposed archives it; bookings ahead go.
      'inventory.item.withdrawn': 'follow-origin',
      'core.space.managed-changed': 'follow-managed',
      'core.space.archived': 'follow-archived',
      'core.venue.archived': 'follow-archived',
      'core.performance.scheduled': 'displace-for-performance',
      'core.performance.rescheduled': 'displace-for-performance',
      'core.performance.moved': 'displace-for-performance',
      'core.closure.created': 'displace-for-closure',
      'spaces.booking.requested': 'tell-approvers',
    },
  },

  jobs: {
    // The rest of a displacement (L1, L2, L4) past the set limit, soonest first, until none is left.
    'spaces.clear-window': job({
      payload: z.union([
        z.object({ reason: z.literal('performance'), performanceId: z.string() }),
        z.object({ reason: z.literal('closure'), closureId: z.string() }),
        z.object({ reason: z.literal('bookable-removed'), spaceId: z.string().optional(), venueId: z.string().optional() }),
        z.object({ reason: z.literal('origin-removed'), bookableId: z.string() }),
      ]),
      lane: 'bulk',
    }),
    // A4: the booker is told of a confirm that could be undone once the Undo has passed.
    'spaces.tell-confirmed': job({ payload: z.object({ bookingId: z.string(), decidedAt: z.number().int() }) }),
  },

  presets: {
    'amateur-company': { settings: { 'spaces.bookings.max-ahead': '180d' } },
    'small-venue': { settings: { 'spaces.bumping.enabled': false, 'spaces.calendar.show-details': 'purpose' } },
  },
})
