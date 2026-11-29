// Part 3, "A document": its state is derived on each read from its review date and its versions'
// sign-offs, never stored. Pure, so the rules are tested without a database.
import { previousDate } from '#kit/clock'
import type { DocumentState } from '../../shared/governance'

export interface StateFacts { retired: boolean, current: number | null, nextReviewOn: string | null }

export function documentState(doc: StateFacts, on: string, warningDays: number): DocumentState {
  if (doc.retired) return 'retired'
  if (doc.current === null) return 'draft'
  if (!doc.nextReviewOn) return 'current'
  if (doc.nextReviewOn < on) return 'lapsed'
  return doc.nextReviewOn <= previousDate(on, -warningDays) ? 'review-due' : 'current'
}
