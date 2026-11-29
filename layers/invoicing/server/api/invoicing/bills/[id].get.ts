// S4: one bill with its lines, the supplier's file, its payments and what the viewer may do with it.
import { getRouterParam } from 'h3'
import { can, defineRoute } from '#kit'
import { fileUrl } from '#modules/core'
import { disbursementsOf, payeeFor } from '#modules/payments'
import { linesOf } from '../../../invoices'
import { billChoices, billPowers, requireBill } from '../../../bills'
import { payMethods, supplierOf } from '../../../bill-payments'

export default defineRoute({
  ability: 'invoicing.bill.view',
  record: event => ['invoicing.invoice', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (_event, { record, actor }) => {
  const bill = await requireBill(record!.id)
  const powers = await billPowers(actor, bill)
  const canPay = bill.state === 'open' && (await can(actor, 'payments.disbursement.record')).allowed
  const supplier = canPay ? supplierOf(bill) : null
  const payee = supplier ? await payeeFor(supplier) : null
  return {
    bill,
    lines: await linesOf(bill.id),
    fileUrl: bill.pdfFileId ? await fileUrl(bill.pdfFileId) : null,
    choices: powers.canEdit || powers.canApprove ? await billChoices() : null,
    payments: (await disbursementsOf({ module: 'invoicing', record: bill.id })).map(({ payeeId: _, ...p }) => p),
    pay: canPay ? { methods: await payMethods(), payee: payee && { held: payee.held, initial: payee.initial, lastDigits: payee.lastDigits } } : null,
    ...powers,
  }
})
