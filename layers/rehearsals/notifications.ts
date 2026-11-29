// Rehearsals' messages (spec part 4, "Notification topic and types"), added with the rules that send them.
const members = { side: 'members' as const, channels: ['email' as const, 'inbox' as const] }

export const notificationTopics = [{ id: 'rehearsals.calls', side: 'members' as const, order: 75 }]

export const notificationTypes = [{
  // B5: a call's room was declined, expired, bumped or cancelled; the people called are not told.
  id: 'rehearsals.manager.room-lost',
  category: 'transactional' as const,
  ...members,
  link: '/members/productions/{{ slug }}?tab=rehearsals&call={{ callId }}',
  variables: { production: 'text' as const, call: 'text' as const, when: 'text' as const, room: 'text' as const, reason: 'text' as const, slug: 'text' as const, callId: 'text' as const },
  wording: {
    'en-GB': {
      subject: 'Room lost: {{ call }}, {{ when }}',
      body: 'The room for **{{ call }}** ({{ production }}, {{ when }}) is no longer held: {{ room }} was {{ reason }}.\n\nThe call still stands and nobody called has been told. Choose another room or time, or cancel the call.',
      action: 'Open the call',
    },
  },
}]
