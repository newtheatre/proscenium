// Fundraising's part of a payment (FR-02, M1, D6): settle receives the gift; a refund reverses what was
// refunded; an unfinished payment abandons the gift. HMRC's payment of a claim and a funder's payment of
// a grant, a banked collection and a sponsor paying by bank settle here too. Each is safe to run twice.
import { first, nowMs, type UnitView } from '#kit'
import type { Part, Settlement } from '#modules/payments'
import { claimSettled, isClaim } from '../../claim-money'
import { donationFor, fundAccount, receive } from '../../receipt'
import { grantSettled, isGrant } from '../../grant-money'
import { collectionSettled, isCollection } from '../../collection-bank'
import { isSponsorship, sponsorshipSettled } from '../../sponsorship-money'

const byBank = (record: string) => isClaim(record) || isGrant(record) || isCollection(record) || isSponsorship(record)

export default {
  settle(unit: UnitView, part: Part) {
    if (isClaim(part.record)) return claimSettled(unit, part)
    if (isGrant(part.record)) return grantSettled(unit, part)
    if (isSponsorship(part.record)) return sponsorshipSettled(unit, part)
    return isCollection(part.record) ? collectionSettled(unit, part) : receive(unit, part)
  },

  async refunded(unit: UnitView, part: Part, refund: { id: string, amountMinor: number }) {
    if (byBank(part.record)) throw new Error(`The payment for ${part.record} came by bank and cannot be refunded here`)
    const gift = await donationFor(part)
    if (!gift) throw new Error(`No donation ${part.record} for payment part ${part.id}`)
    unit.add({
      sql: `UPDATE fundraising_donations SET refunded_minor = refunded_minor + ?,
        state = CASE WHEN refunded_minor + ? >= amount_minor THEN 'refunded' ELSE state END,
        sds_status = CASE WHEN sds_status = 'eligible' THEN 'excluded' ELSE sds_status END, updated_at = ?
        WHERE id = ? AND state = 'received' AND refunded_minor + ? <= amount_minor`,
      params: [refund.amountMinor, refund.amountMinor, nowMs(), gift.id, refund.amountMinor],
    }).expect(1, { code: 'fundraising.refund.too-much', reason: 'More would be refunded than was given.' })
    unit.announce('fundraising.donation.refunded', { donationId: gift.id, refundedMinor: gift.refunded_minor + refund.amountMinor }, { record: ['fundraising.donation', gift.id] })
    return [{ account: fundAccount(gift.fund_id), amountMinor: refund.amountMinor, productionId: gift.production_id }]
  },

  release(unit: UnitView, part: Part) {
    unit.add({ sql: "UPDATE fundraising_donations SET state = 'abandoned', updated_at = ? WHERE id = ? AND state = 'pending' AND intent_id = ?", params: [nowMs(), part.record, part.intentId] })
  },

  async describe(record: string) {
    if (isClaim(record)) {
      const claim = await first<{ number: number }>('SELECT number FROM fundraising_claims WHERE id = ?', record)
      return claim ? { reference: `Gift Aid claim ${claim.number}`, buyer: 'HMRC', to: `/console/fundraising/gift-aid/claims/${record}` } : null
    }
    if (isCollection(record)) return { reference: 'Collection', buyer: null, to: '/console/fundraising/collections' }
    if (isSponsorship(record)) {
      const s = await first<{ name: string }>('SELECT sponsor_name AS name FROM fundraising_sponsorships WHERE id = ?', record)
      return s ? { reference: 'Sponsorship', buyer: s.name, to: `/console/fundraising/sponsorships/${record}` } : null
    }
    if (isGrant(record)) {
      const grant = await first<{ title: string, funder: string }>('SELECT title, funder_name AS funder FROM fundraising_grant_applications WHERE id = ?', record)
      return grant ? { reference: grant.title, buyer: grant.funder, to: `/console/fundraising/grants/${record}` } : null
    }
    const row = await first<{ reference: string | null, donor: string | null }>('SELECT reference, coalesce(donor_name, acknowledge_as) AS donor FROM fundraising_donations WHERE id = ?', record)
    return row ? { reference: row.reference ?? 'Gift', buyer: row.donor, to: `/console/fundraising/donations/${record}` } : null
  },
} satisfies Settlement
