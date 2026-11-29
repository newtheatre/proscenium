// Money paid out for a bill (IE-22, IE-23): allocated against the bill, undone by a reversal.
import type { DisbursementHandler } from '#modules/payments'
import { reverseBill, settleBill, supplierOf } from '../../bill-payments'
import { getBill } from '../../bills'

export default {
  settle: settleBill,
  reversed: reverseBill,
  async payee(record: string) {
    const bill = await getBill(record)
    return bill ? supplierOf(bill) : null
  },
} satisfies DisbursementHandler
