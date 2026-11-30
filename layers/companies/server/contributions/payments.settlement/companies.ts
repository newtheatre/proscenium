// Companies' part of a payment (rules M2, M3): a hire deposit is held when it arrives and released from
// deposits held when Payments gives it back. The record is the engagement.
import { first, type UnitView } from '#kit'
import type { Part, Settlement } from '#modules/payments'
import { depositRefunded, depositSettled } from '../../deposits'

export default {
  settle: (unit: UnitView, part: Part) => depositSettled(unit, part),
  refunded: (unit: UnitView, part: Part, refund: { id: string, amountMinor: number }) => depositRefunded(unit, part, refund),
  async describe(record: string) {
    const row = await first<{ title: string, company: string }>('SELECT e.title, c.name AS company FROM companies_engagements e JOIN companies_companies c ON c.id = e.company_id WHERE e.id = ?', record)
    return row ? { reference: `Deposit, ${row.title}`, buyer: row.company, to: `/console/companies/engagements/${record}` } : null
  },
} satisfies Settlement
