// SD8: a collection for another charity is fixed once handed over, so a fundraising manager puts a
// mistake right, giving a reason. Its amount, charity and days change; nothing else is touched.
import { z } from 'zod'
import { refuse, today, type UnitView } from '#kit'
import type { Collection } from './collections'

export const COLLECTION_CORRECTION_REASONS = ['miscounted', 'wrong-charity', 'wrong-date'] as const

export const collectionCorrection = z.object({
  beneficiaryName: z.string().trim().min(1).max(120), // not-policy: the column's bound
  collectedOn: z.iso.date(),
  handedOverOn: z.iso.date(),
  totalMinor: z.number().int().min(1),
  reason: z.enum(COLLECTION_CORRECTION_REASONS),
}).strict()
export type CollectionCorrection = z.infer<typeof collectionCorrection>

const field = (name: string, code: string, reason: string) => refuse(code, reason, { status: 422, fields: { [name]: code } }) // not-policy: HTTP status

export async function correctCollection(unit: UnitView, c: Collection, input: CollectionCorrection): Promise<void> {
  if (c.state !== 'handed-over' || !c.beneficiaryName)
    refuse('fundraising.collection.not-handed-over', 'Only a collection already handed over to its charity is corrected here.', { status: 409, remedy: 'Until then, its counters change it.' }) // not-policy: HTTP status
  if (input.collectedOn > input.handedOverOn) field('collectedOn', 'fundraising.collection.hand-over-date', 'It was handed over on or after the day it was collected, and not later than today.')
  if (input.handedOverOn > await today()) field('handedOverOn', 'fundraising.collection.hand-over-date', 'It was handed over on or after the day it was collected, and not later than today.')
  const was = [c.beneficiaryName, c.collectedOn, c.handedOverOn, c.totalMinor]
  const now = [input.beneficiaryName, input.collectedOn, input.handedOverOn, input.totalMinor]
  if (was.every((v, i) => v === now[i])) field('totalMinor', 'fundraising.collection.unchanged', 'Nothing has changed, so there is nothing to correct.')
  unit.add({
    sql: `UPDATE fundraising_collections SET beneficiary_name = ?, collected_on = ?, handed_over_on = ?, total_minor = ?
      WHERE id = ? AND beneficiary_name = ? AND collected_on = ? AND handed_over_on = ? AND total_minor = ?`,
    params: [...now, c.id, ...was],
  }).expect(1, { code: 'fundraising.collection.changed', reason: 'This collection changed while you were looking at it.' })
  unit.audit({ action: 'update', record: ['fundraising.collection', c.id], detail: { reason: input.reason, fromMinor: c.totalMinor, toMinor: input.totalMinor } })
}
