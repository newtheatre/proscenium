// Paying an invoice by card from its public page (IE-12, rule I-22): what is owed, as one payment through
// Payments' online provider. A payment that lands after the invoice is settled another way is refused by
// the settle handler, so Payments holds it as unfulfilled and gives it back.
import { createUnit, nowMs, refuse } from '#kit'
import { collect, intentStatus, methodsFor, openIntentOf, refreshIntent, startAttempt, type StartResult } from '#modules/payments'
import { formatMoney } from './money'
import { byLink, cardOffered } from './public'

const PAY_WITHIN = 30 * 60_000 // not-policy: long enough to type a card's details

async function payable(token: string) {
  const invoice = await byLink(token)
  if (!invoice) refuse('invoicing.link.not-found', 'This link does not open an invoice, or it has expired.', { status: 404, remedy: 'Ask the theatre to send it again.' })
  return invoice!
}

/** Starts a card payment for what is owed now, or takes up the one already started for it. */
export async function payByCard(token: string, origin: string, expectedOwedMinor: number): Promise<StartResult & { intentId: string }> {
  const invoice = await payable(token)
  if (!await cardOffered()) refuse('invoicing.pay.online-off', 'This invoice cannot be paid by card here.', { status: 409, remedy: 'Pay by bank transfer, using the details on the invoice.' })
  const owed = invoice.totalMinor - invoice.allocatedMinor
  if (invoice.state !== 'open' || invoice.kind !== 'invoice' || owed <= 0) refuse('invoicing.invoice.not-open', 'Nothing is owed on this invoice.', { status: 409 })
  // Decision 0004: the payer pays the figure the page showed, or is told what is owed now.
  if (owed !== expectedOwedMinor)
    refuse('invoicing.pay.owed-changed', `${await formatMoney(owed, invoice.currency)} is owed now, not the ${await formatMoney(expectedOwedMinor, invoice.currency)} shown.`, { status: 409, remedy: 'Reload the invoice and pay what it shows.' })
  const owner = { module: 'invoicing', record: invoice.id }
  let intentId = await openIntentOf(owner)
  if (!intentId) {
    const unit = createUnit()
    intentId = (await collect(unit.view(), { parts: [{ owner, amountMinor: owed }], currency: invoice.currency, expiresAt: nowMs() + PAY_WITHIN })).intentId
    await unit.commit()
  }
  const [offer] = await methodsFor('online')
  return { intentId, ...await startAttempt(intentId, { method: offer!.method, providerAccountId: offer!.providerAccountId, origin }) }
}

/** Back from the card form: asks the provider now rather than waiting for its webhook. */
export async function checkCard(token: string, intentId: string): Promise<void> {
  const invoice = await payable(token)
  const status = await intentStatus(intentId)
  if (status?.parts.some(p => p.owner.module === 'invoicing' && p.owner.record === invoice.id)) await refreshIntent(intentId)
}
