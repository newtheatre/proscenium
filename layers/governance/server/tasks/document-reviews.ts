// Daily at 07:00 (D7, GV-09, GV-21): policy documents catch up with their pages, then one digest a
// person for documents entering review due, then each lapse announced. Each is its own unit, told once.
import { defineTask, inOwnUnits } from '#kit'
import { catchUp, documentsBehind } from '../register/policies'
import { announceLapse, dueLapses, dueReviews, markWarned, ownersOf, sendDigest } from '../register/reviews'
import type { DueDocument } from '../register/reviews'

const PAGES = 20 // not-policy: a bound on one run; the next run carries on

async function byOwner(docs: DueDocument[]): Promise<[string, DueDocument[]][]> {
  const people = new Map<string, DueDocument[]>()
  for (const doc of docs) for (const id of await ownersOf(doc)) people.set(id, [...people.get(id) ?? [], doc])
  return [...people]
}

export default defineTask(async () => {
  for (let page = 0; page < PAGES; page++) {
    const behind = await documentsBehind()
    if (!behind.length || !await inOwnUnits(behind, catchUp, { event: 'governance.reviews-failed', what: 'policy' })) break
  }
  for (let page = 0; page < PAGES; page++) {
    const due = await dueReviews()
    if (!due.length) break
    await inOwnUnits(await byOwner(due), (unit, [accountId, docs]) => sendDigest(unit, accountId, docs), { event: 'governance.reviews-failed', what: 'digest' })
    if (!await inOwnUnits(due, markWarned, { event: 'governance.reviews-failed', what: 'warning' })) break
  }
  for (let page = 0; page < PAGES; page++) {
    const due = await dueLapses()
    if (!due.length || !await inOwnUnits(due, announceLapse, { event: 'governance.reviews-failed', what: 'lapse' })) break
  }
})
