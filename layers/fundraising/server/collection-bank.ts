// Banking a collection for a fund (FR-39, SD2, SD3): Payments' bank receipt service records the money
// and Fundraising makes its donations in the same unit: the counted part for the scheme, and any notes
// over the limit apart, never in it.
import { z } from 'zod'
import { newId, nowMs, refuse, today, type Actor, type UnitView } from '#kit'
import { recordReceived, type OwnerEntry, type Part } from '#modules/payments'
import { requireCollection, type Collection } from './collections'
import { fundAccount, NEXT_REFERENCE } from './receipt'

export const bankFields = z.object({
  bankedOn: z.iso.date(),
  providerAccountId: z.string().min(1),
  reference: z.string().trim().min(1).max(80), // not-policy: a bank reference's length
}).strict()

export const isCollection = (record: string) => record.startsWith('gco_')
const CHANGED = { code: 'fundraising.collection.changed', reason: 'This collection changed while you were looking at it.' }

/** SD3: only once a second person has checked it, on or after the day it was collected. */
export async function bankCollection(unit: UnitView, actor: Actor, c: Collection, input: z.infer<typeof bankFields>): Promise<void> {
  if (!c.fundId) refuse('fundraising.collection.for-charity', 'This collection is for another charity, so it is handed over, not banked.', { status: 409 })
  if (c.state !== 'held') refuse('fundraising.collection.not-held', c.state === 'counted' ? 'A second person must check the count first.' : 'This collection has already been banked.', { status: 409 })
  if (input.bankedOn < c.collectedOn || input.bankedOn > await today())
    refuse('fundraising.collection.bank-date', 'It was banked on or after the day it was collected, and not later than today.', { status: 422, fields: { bankedOn: 'fundraising.collection.bank-date' } })
  unit.add({ sql: 'UPDATE fundraising_collections SET banked_on = ? WHERE id = ? AND checked_by_id IS NOT NULL AND banked_on IS NULL AND fund_id IS NOT NULL', params: [input.bankedOn, c.id] }).expect(1, CHANGED)
  await recordReceived(unit, { owner: { module: 'fundraising', record: c.id }, amountMinor: c.totalMinor, providerAccountId: input.providerAccountId, receivedOn: input.bankedOn, reference: input.reference, by: actor.accountId! })
  unit.audit({ action: 'state', record: ['fundraising.collection', c.id], detail: { to: 'banked', bankedOn: input.bankedOn } })
}

/** Payments' settle for a banked collection: its donations, received on the day it was collected (M1). */
export async function collectionSettled(unit: UnitView, part: Part): Promise<OwnerEntry[]> {
  const c = await requireCollection(part.record)
  if (!c.fundId || part.amountMinor !== c.totalMinor) throw new Error(`Payment part ${part.id} does not match collection ${c.id}`)
  const at = nowMs()
  const parts = [{ amount: c.totalMinor - c.overLimitMinor, sds: 'eligible' }, { amount: c.overLimitMinor, sds: 'excluded' }].filter(p => p.amount > 0)
  for (const [i, p] of parts.entries()) {
    const id = newId('gdn')
    unit.add({
      sql: `INSERT INTO fundraising_donations (id, amount_minor, currency, fund_id, channel, state, received_on, reference, sds_status, created_at, updated_at)
        VALUES (?, ?, ?, ?, 'collection', 'received', ?, ${NEXT_REFERENCE}, ?, ?, ?)`,
      params: [id, p.amount, c.currency, c.fundId, c.collectedOn, p.sds, at, at],
    })
    if (i === 0) unit.add({ sql: 'UPDATE fundraising_collections SET donation_id = ? WHERE id = ?', params: [id, c.id] })
    unit.announce('fundraising.donation.received', { donationId: id, fundId: c.fundId, campaignId: null, productionId: null, amountMinor: p.amount, channel: 'collection' }, { record: ['fundraising.donation', id] })
  }
  return [{ account: fundAccount(c.fundId), amountMinor: -part.amountMinor, productionId: null }]
}
