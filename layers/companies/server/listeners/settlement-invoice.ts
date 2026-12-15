// I-39: Invoices issued, was paid for or credited a document raised for a settlement (S9, S10).
import { defineListener } from '#kit'
import { documentMoved } from '../settlement-invoice'

const STEPS = { 'invoicing.invoice.issued': 'issued', 'invoicing.invoice.paid': 'paid', 'invoicing.invoice.credited': 'credited' } as const

export default defineListener(async (event, unit) => {
  const p = event.payload as { invoiceId: string, sourceModule?: string | null, sourceType?: string | null, sourceId?: string | null, inFull?: boolean }
  if (p.sourceModule !== 'companies' || p.sourceType !== 'settlement' || !p.sourceId) return
  await documentMoved(unit, p.sourceId, { invoiceId: p.invoiceId, step: STEPS[event.name as keyof typeof STEPS], inFull: p.inFull })
})
