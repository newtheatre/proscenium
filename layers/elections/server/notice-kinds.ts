// EL-22: the notices that go to a whole electorate through the job elections.send-notices.
import type { UnitView } from '#kit'

export const BULK_NOTICES = ['notice', 'nominations-open', 'voting-open', 'voting-reminder', 'results-declared', 'cancelled'] as const
export type BulkNotice = typeof BULK_NOTICES[number]
export interface NoticePage { electionId: string, kind: BulkNotice, after: string | null }

export function queueNotice(unit: UnitView, electionId: string, kind: BulkNotice, options: { after?: string, delay?: number } = {}): void {
  unit.enqueue('elections.send-notices', { electionId, kind, after: options.after ?? null }, options.delay ? { delay: options.delay } : {})
}
