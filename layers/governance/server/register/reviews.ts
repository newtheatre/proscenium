// Review reminders and lapsing (D7, GV-09): state is derived, so the task only tells. Each document
// is told once per review date through a marker written on the statement's predicate; a sign-off that
// moves the date makes it due to be told again.
import { all, dayInWords, nowMs, today, useSetting } from '#kit'
import type { UnitView } from '#kit'
import { previousDate } from '#kit/clock'
import { canonicalAccount, holdersOf, notify } from '#modules/core'
import { officeHolders } from '../office'

const DAY = 86_400 // not-policy: seconds in a day
const PAGE = 100 // not-policy: a bound on one run; the next run carries on

export interface DueDocument { id: string, title: string, kind: string, recordType: string | null, recordId: string | null, nextReviewOn: string, ownerPostId: string | null, ownerAccountId: string | null }

const DUE = `SELECT id, title, kind, record_type AS recordType, record_id AS recordId, next_review_on AS nextReviewOn, owner_post_id AS ownerPostId,
  owner_account_id AS ownerAccountId FROM governance_documents WHERE retired_at IS NULL AND next_review_on IS NOT NULL`

/** Documents inside the warning period, not yet told for this review date. */
export async function dueReviews(): Promise<DueDocument[]> {
  const on = await today()
  const until = previousDate(on, -Math.round(await useSetting('governance.documents.due-warning') as number / DAY))
  return all<DueDocument>(`${DUE} AND next_review_on >= ?1 AND next_review_on <= ?2 AND review_warned_for IS NOT next_review_on ORDER BY next_review_on, id LIMIT ?3`, on, until, PAGE) // not-policy: bound parameters
}

/** Documents past their review date whose lapse has not been announced for this date. */
export async function dueLapses(): Promise<DueDocument[]> {
  return all<DueDocument>(`${DUE} AND next_review_on < ? AND lapse_announced_for IS NOT next_review_on ORDER BY next_review_on, id LIMIT ?`, await today(), PAGE)
}

/** GV-09.3: the owner is the person named, or whoever holds the owning post on the day. */
export async function ownersOf(doc: Pick<DueDocument, 'ownerPostId' | 'ownerAccountId'>): Promise<string[]> {
  if (doc.ownerAccountId) return [await canonicalAccount(doc.ownerAccountId)]
  return doc.ownerPostId ? officeHolders({ post: doc.ownerPostId }) : []
}

/** GV-09.1: one digest a day for a person, of every document of theirs that came due. */
export async function sendDigest(unit: UnitView, accountId: string, docs: DueDocument[]): Promise<void> {
  const lines = docs.map(d => `- ${d.title}, by ${dayInWords(d.nextReviewOn)}`).join('\n')
  await notify(unit, 'governance.document-review-due', { to: accountId, variables: { documents: lines }, dedupeKey: `review-due:${await today()}` })
  unit.audit(docs.map(d => ({ action: 'update', record: ['governance.document', d.id] as const, detail: { reviewDigest: true } })))
}

export function markWarned(unit: UnitView, doc: DueDocument): void {
  unit.add({ sql: 'UPDATE governance_documents SET review_warned_for = ?, updated_at = ? WHERE id = ? AND next_review_on = ? AND review_warned_for IS NOT next_review_on', params: [doc.nextReviewOn, nowMs(), doc.id, doc.nextReviewOn] })
    .expect(1, { code: 'governance.document.warned', reason: 'This review was told a moment ago.' })
  unit.audit({ action: 'update', record: ['governance.document', doc.id], detail: { reviewWarnedFor: doc.nextReviewOn } })
  unit.announce('governance.document.review-due', { documentId: doc.id, kind: doc.kind, nextReviewOn: doc.nextReviewOn }, { record: ['governance.document', doc.id] })
}

/** D7, GV-09.2: announced once per review date, and told to the owner and the register's managers. */
export async function announceLapse(unit: UnitView, doc: DueDocument): Promise<void> {
  unit.add({ sql: 'UPDATE governance_documents SET lapse_announced_for = ?, updated_at = ? WHERE id = ? AND next_review_on = ? AND lapse_announced_for IS NOT next_review_on', params: [doc.nextReviewOn, nowMs(), doc.id, doc.nextReviewOn] })
    .expect(1, { code: 'governance.document.lapse-announced', reason: 'This lapse was announced a moment ago.' })
  unit.audit({ action: 'update', record: ['governance.document', doc.id], detail: { lapseAnnouncedFor: doc.nextReviewOn } })
  unit.announce('governance.document.lapsed', { documentId: doc.id, kind: doc.kind, recordType: doc.recordType, recordId: doc.recordId }, { record: ['governance.document', doc.id] })
  const to = [...new Set([...await ownersOf(doc), ...await holdersOf('governance.document.manage')])]
  if (!to.length) return
  await notify(unit, 'governance.document-lapsed', { to, variables: { title: doc.title, date: dayInWords(doc.nextReviewOn), document: doc.id }, dedupeKey: `lapsed:${doc.id}:${doc.nextReviewOn}`, subject: ['governance.document', doc.id] })
}
