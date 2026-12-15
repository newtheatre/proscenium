// Money paid out for a bill (IE-22, IE-23) or given back on a credit note (IE-16): allocated against
// it, undone by a reversal.
import type { DisbursementHandler } from '#modules/payments'
import { reverseBill, settleBill, supplierOf } from '../../bill-payments'
import { settleGiveBack } from '../../give-back'
import { getInvoice } from '../../invoices'

export default {
  async settle(unit, part) {
    const record = await getInvoice(part.ownerRecord)
    return record?.direction === 'out' && record.kind === 'credit_note' ? settleGiveBack(unit, part) : settleBill(unit, part)
  },
  reversed: reverseBill,
  async payee(record: string) {
    const found = await getInvoice(record)
    return found ? supplierOf(found) : null
  },
} satisfies DisbursementHandler
