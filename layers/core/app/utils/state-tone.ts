// One colour for one state in every module (UI review, core-kit 3): a state's word picks its tone, so
// "draft" or "cancelled" looks the same on a production, a booking and a campaign.
export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

const TONES: Record<StatusTone, readonly string[]> = {
  success: ['active', 'accepted', 'approved', 'confirmed', 'done', 'live', 'on-sale', 'open', 'paid', 'present', 'published', 'received', 'succeeded', 'verified'],
  warning: ['awaiting', 'due', 'held', 'lapsed', 'overdue', 'paused', 'pending', 'reported', 'requested', 'reserved', 'waiting'],
  danger: ['declined', 'failed', 'refused', 'rejected'],
  info: ['planning', 'previewed', 'proposed', 'ready', 'running', 'scheduled', 'sent', 'submitted'],
  neutral: ['abandoned', 'archived', 'cancelled', 'closed', 'completed', 'draft', 'ended', 'expired', 'released', 'removed', 'retired', 'superseded', 'undone', 'unpublished', 'withdrawn'],
}
const BY_STATE = new Map(Object.entries(TONES).flatMap(([tone, states]) => states.map(s => [s, tone as StatusTone])))

/** The tone for a state's key, such as `draft` or `on-sale`; a state the kit does not know is neutral. */
export function stateTone(state: string): StatusTone {
  return BY_STATE.get(state) ?? 'neutral'
}
