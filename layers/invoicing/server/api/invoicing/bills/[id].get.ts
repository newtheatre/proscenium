// S4: one bill with its lines, the supplier's file, its payments and what the viewer may do with it.
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute } from '#kit'
import { fileUrl } from '#modules/core'
import { disbursementsOf, outsideAccounts, payeeFor } from '#modules/payments'
import { linesOf } from '../../../invoices'
import { billChoices, billPowers, requireBill } from '../../../bills'
import { payMethods, supplierOf } from '../../../bill-payments'
import { budgetLineChoices, codingWarnings } from '../../../cost-coding'
import { supplierCreditPowers } from '../../../supplier-credits'

export default defineRoute({
  ability: 'invoicing.bill.view',
  record: event => ['invoicing.invoice', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record, actor }) => {
  const bill = await requireBill(record!.id)
  const powers = await billPowers(actor, bill)
  const canPay = bill.kind === 'invoice' && bill.state === 'open' && (await can(actor, 'payments.disbursement.record')).allowed
  const supplier = canPay ? supplierOf(bill) : null
  const payee = supplier ? await payeeFor(supplier) : null
  const credit = await supplierCreditPowers(actor, bill)
  const lines = await linesOf(bill.id)
  return {
    bill,
    lines,
    fileUrl: bill.pdfFileId ? await fileUrl(bill.pdfFileId) : null,
    choices: powers.canEdit || powers.canApprove ? { ...await billChoices(), budgetLines: await budgetLineChoices() } : null,
    overBudget: bill.state === 'draft' || bill.state === 'submitted' ? await codingWarnings(lines) : [],
    payments: (await disbursementsOf({ module: 'invoicing', record: bill.id })).map(({ payeeId: _, ...p }) => p),
    pay: canPay ? { methods: await payMethods(), payee: payee && { held: payee.held, initial: payee.initial, lastDigits: payee.lastDigits } } : null,
    paymentAccounts: credit.canReceive ? await outsideAccounts() : [],
    ...powers,
    ...credit,
  }
})
