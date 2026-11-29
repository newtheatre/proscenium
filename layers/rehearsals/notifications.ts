// Rehearsals' messages (spec part 4, "Notification topic and types"), added with the rules that send them.
const members = { side: 'members' as const, channels: ['email' as const, 'inbox' as const] }

export const notificationTopics = [{ id: 'rehearsals.calls', side: 'members' as const, order: 75 }]

const text = 'text' as const
const callLink = '/account/rehearsals/{{ callId }}'
const managerLink = '/members/productions/{{ slug }}?tab=rehearsals.rehearsals&call={{ callId }}'
const aboutCall = { production: text, call: text, when: text, slug: text, callId: text }
const told = { category: 'transactional' as const, ...members }

export const notificationTypes = [{
  // R2, R3: a sent report, or a note added after it, for rehearsals.reports.send-to's people.
  id: 'rehearsals.report.sent',
  category: 'optional' as const,
  ...members,
  topic: 'rehearsals.calls',
  link: '/members/productions/{{ slug }}',
  variables: { ...aboutCall, report: text },
  wording: { 'en-GB': { subject: 'Rehearsal report: {{ call }}, {{ when }}', body: 'The rehearsal report for **{{ call }}** ({{ production }}, {{ when }}).\n\n{{ report }}', action: 'Open the production' } },
}, {
  // S1, S2, S3: one message each when a sheet is issued, holding only the person's own calls.
  id: 'rehearsals.sheet.yours',
  ...told,
  link: '/account/rehearsals',
  variables: { production: text, number: text, intro: text, calls: text, slug: text },
  wording: { 'en-GB': { subject: 'Call sheet {{ number }}: {{ production }}', body: '{{ intro }}\n\n{{ calls }}', action: 'See the schedule' } },
}, {
  // S4 and N2: a call published on its own, or someone newly called to a published one.
  id: 'rehearsals.call.yours',
  ...told,
  link: callLink,
  variables: { ...aboutCall, yours: text },
  wording: { 'en-GB': { subject: 'Called: {{ call }}, {{ when }}', body: 'You are called to **{{ call }}** for {{ production }}.\n\n{{ yours }}', action: 'Open the call' } },
}, {
  // N2, N3: what changed, as it now stands, for the people it affects.
  id: 'rehearsals.call.changed',
  ...told,
  link: callLink,
  variables: { ...aboutCall, yours: text },
  wording: { 'en-GB': { subject: 'Changed: {{ call }}, {{ when }}', body: '**{{ call }}** for {{ production }} has changed. This is how it stands now.\n\n{{ yours }}', action: 'Open the call' } },
}, {
  id: 'rehearsals.call.cancelled',
  ...told,
  link: callLink,
  variables: { ...aboutCall, note: text },
  wording: { 'en-GB': { subject: 'Cancelled: {{ call }}, {{ when }}', body: '**{{ call }}** for {{ production }} on {{ when }} is cancelled.\n\n{{ note }}', action: 'See the schedule' } },
}, {
  // L1: the production cancelled or withdrawn, once to each person, listing the calls they had.
  id: 'rehearsals.production.cancelled',
  ...told,
  link: '/account/rehearsals',
  variables: { production: text, slug: text, calls: text },
  wording: { 'en-GB': { subject: 'Rehearsals cancelled: {{ production }}', body: '{{ production }} has been cancelled, so its rehearsals are too. These were your calls:\n\n{{ calls }}', action: 'See your calls' } },
}, {
  // N2: someone taken off a published call they had been told about.
  id: 'rehearsals.call.uncalled',
  ...told,
  link: callLink,
  variables: aboutCall,
  wording: { 'en-GB': { subject: 'No longer called: {{ call }}, {{ when }}', body: 'You are no longer called to **{{ call }}** for {{ production }} on {{ when }}.', action: 'See the schedule' } },
}, {
  // N4: before the person's own call time.
  id: 'rehearsals.call.reminder',
  category: 'optional' as const,
  ...members,
  topic: 'rehearsals.calls',
  link: callLink,
  variables: { ...aboutCall, yours: text },
  wording: { 'en-GB': { subject: 'Reminder: {{ call }}, {{ when }}', body: 'A reminder that you are called to **{{ call }}** for {{ production }}.\n\n{{ yours }}', action: 'Open the call' } },
}, {
  // A2: no answer 48 hours before, when the theatre asks people to confirm.
  id: 'rehearsals.call.confirm-nudge',
  category: 'optional' as const,
  ...members,
  topic: 'rehearsals.calls',
  link: callLink,
  variables: { ...aboutCall, yours: text },
  wording: { 'en-GB': { subject: 'Please confirm: {{ call }}, {{ when }}', body: 'Please say you have seen your call to **{{ call }}** for {{ production }}, or tell the stage manager you cannot make it.\n\n{{ yours }}', action: 'Answer' } },
}, {
  // A1: someone called says they cannot come; it does not change who is called.
  id: 'rehearsals.manager.cannot-come',
  category: 'optional' as const,
  ...members,
  topic: 'rehearsals.calls',
  link: managerLink,
  variables: { ...aboutCall, person: text, note: text },
  wording: { 'en-GB': { subject: 'Cannot come: {{ person }}, {{ call }}', body: '{{ person }} cannot make **{{ call }}** ({{ production }}, {{ when }}).\n\n{{ note }}\n\nThey are still called; you decide what changes.', action: 'Open the call' } },
}, {
  // B6: a published call's room is still awaiting a decision close to the day; once per call.
  id: 'rehearsals.manager.room-unconfirmed',
  category: 'transactional' as const,
  ...members,
  link: managerLink,
  variables: { ...aboutCall, room: text },
  wording: {
    'en-GB': {
      subject: 'Room not confirmed: {{ call }}, {{ when }}',
      body: 'The room for **{{ call }}** ({{ production }}, {{ when }}) is still waiting for a decision: {{ room }} has not been confirmed.\n\nThe people called see "room to be confirmed". Ask whoever manages the room, or choose another room or time.',
      action: 'Open the call',
    },
  },
}, {
  // B5: a call's room was declined, expired, bumped or cancelled; the people called are not told.
  id: 'rehearsals.manager.room-lost',
  category: 'transactional' as const,
  ...members,
  link: managerLink,
  variables: { production: 'text' as const, call: 'text' as const, when: 'text' as const, room: 'text' as const, reason: 'text' as const, slug: 'text' as const, callId: 'text' as const },
  wording: {
    'en-GB': {
      subject: 'Room lost: {{ call }}, {{ when }}',
      body: 'The room for **{{ call }}** ({{ production }}, {{ when }}) is no longer held: {{ room }} was {{ reason }}.\n\nThe call still stands and nobody called has been told. Choose another room or time, or cancel the call.',
      action: 'Open the call',
    },
  },
}]
