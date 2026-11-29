import type { MeetingState } from '../../shared/governance'

/** A held meeting still owes its minutes, so it reads as something to do. */
export const MEETING_TONES: Record<MeetingState, 'neutral' | 'info' | 'warning' | 'success'> = { draft: 'neutral', agenda_sent: 'info', held: 'warning', minutes_approved: 'success', cancelled: 'neutral' }
