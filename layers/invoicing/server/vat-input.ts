// What the VAT screen and its download take: a range of days, opening on the last closed period. It
// shows bills' VAT as well as invoices', so it needs both views.
import { z } from 'zod'
import { can, refuse, type Actor } from '#kit'
import { openingVatRange } from './vat'

export const vatRange = z.object({ from: z.iso.date().optional(), to: z.iso.date().optional() }).strict()

export async function rangeFor(actor: Actor, input: z.infer<typeof vatRange>): Promise<{ from: string, to: string }> {
  if (!(await can(actor, 'invoicing.bill.view')).allowed) refuse('core.access.denied', 'The VAT report shows bills too, so it needs the right to see them.', { status: 403 }) // not-policy: HTTP status
  const opening = await openingVatRange()
  return { from: input.from ?? opening.from, to: input.to ?? opening.to }
}
