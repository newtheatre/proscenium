// I-39: Invoices issued, was paid for or credited an invoice raised for a sponsorship.
import { defineListener } from '#kit'
import { invoiceMoved } from '../sponsorship-money'

const STEPS = { 'invoicing.invoice.issued': 'issued', 'invoicing.invoice.paid': 'paid', 'invoicing.invoice.credited': 'credited' } as const

export default defineListener(async (event, unit) => {
  const p = event.payload as { invoiceId: string, sourceModule?: string | null, sourceType?: string | null, sourceId?: string | null }
  if (p.sourceModule !== 'fundraising' || p.sourceType !== 'sponsorship' || !p.sourceId) return
  invoiceMoved(unit, p.sourceId, { invoiceId: p.invoiceId, step: STEPS[event.name as keyof typeof STEPS] })
})
