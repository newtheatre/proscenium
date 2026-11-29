// The words Rehearsals stores (spec part 2 and part 3), shared by the schema, the routes and the screens.
export const SCHEDULE_STATES = ['active', 'closed'] as const
export const TEAM_SEES = ['full', 'own'] as const
export const UNIT_STATES = ['active', 'cut'] as const
export const CALL_STATES = ['draft', 'published', 'cancelled', 'done'] as const
export type CallState = typeof CALL_STATES[number]
export const ROOM_STATES = ['none', 'requested', 'confirmed', 'lost'] as const
export type RoomState = typeof ROOM_STATES[number]
export const ROOM_LOST_REASONS = ['declined', 'expired', 'bumped', 'cancelled'] as const
export type RoomLostReason = typeof ROOM_LOST_REASONS[number]
export const CALLED_THROUGH = ['unit', 'added'] as const
export const RESPONSES = ['none', 'seen', 'cannot'] as const
export const ATTENDANCE = ['present', 'late', 'absent', 'excused'] as const
export const REPORT_STATES = ['draft', 'sent'] as const

// Part 6: the starting call kinds, each naming the slug of the Spaces purpose its room booking uses.
export const CALL_KINDS = [
  { slug: 'rehearsal', label: 'Rehearsal', purpose: 'rehearsal' },
  { slug: 'read-through', label: 'Read-through', purpose: 'rehearsal' },
  { slug: 'music', label: 'Music call', purpose: 'rehearsal' },
  { slug: 'movement', label: 'Movement or dance call', purpose: 'rehearsal' },
  { slug: 'fight', label: 'Fight call', purpose: 'rehearsal' },
  { slug: 'fitting', label: 'Costume fitting', purpose: 'rehearsal' },
  { slug: 'technical', label: 'Technical rehearsal', purpose: 'technical' },
  { slug: 'dress', label: 'Dress rehearsal', purpose: 'technical' },
  { slug: 'photocall', label: 'Photocall', purpose: 'technical' },
] as const
export const CALL_KIND_VOCABULARY = 'rehearsals.call-kind'
/** The purpose a kind the theatre added uses until C1 names another. */
export const DEFAULT_PURPOSE = 'rehearsal'
