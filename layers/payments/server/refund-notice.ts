// Telling the payer that a refund succeeded (payments.refund-sent). Payments holds nobody's details,
// so the owner names who paid; a till sale with nobody named falls back to whoever took its receipt.
import { first, moneyInWords, wordsFrom, type UnitView } from '#kit'
import { notify, notifyAddress } from '#modules/core'
import { settlements, type PartRow } from './intents'
import type { Payer } from './points/settlement'
import catalogue from '../i18n/en-GB.json'

const say = wordsFrom(catalogue)
const CARD = 'payments.refund-sent.how.card'
const HOW: Record<string, string> = {
  'card_online': CARD,
  'card_reader': CARD,
  'card_attested': CARD,
  'cash': 'payments.refund-sent.how.cash',
  'bank-transfer': 'payments.refund-sent.how.bank-transfer',
  'cheque': 'payments.refund-sent.how.cheque',
  'petty-cash': 'payments.refund-sent.how.cash',
}

interface Refunded { refund: { id: string, attempt_id: string, amount_minor: number }, part: PartRow, currency: string, method: string }

async function payerOf({ refund, part }: Refunded): Promise<Payer | null> {
  const handler = (await settlements()).get(part.owner_module)
  const named = await Promise.resolve(handler?.payer?.(part.owner_record)).catch(() => null)
  if (named) return named
  const till = await first<{ account: string }>('SELECT receipt_account_id AS account FROM payments_till_splits WHERE intent_id = ? AND attempt_id = ? AND receipt_account_id IS NOT NULL', part.intent_id, refund.attempt_id)
  return till ? { accountId: till.account } : null
}

/** Tells whoever paid, in the refund's own unit, once; nobody for an anonymous sale. */
export async function tellPayer(unit: UnitView, refunded: Refunded): Promise<void> {
  const payer = await payerOf(refunded)
  if (!payer) return
  const { refund, part, currency, method } = refunded
  const handler = (await settlements()).get(part.owner_module)
  const reference = (await Promise.resolve(handler?.describe?.(part.owner_record)).catch(() => null))?.reference
  const what = reference ? say('payments.refund-sent.what', { reference }) : say('payments.refund-sent.what-unnamed')
  const variables = { amount: await moneyInWords(refund.amount_minor, currency), what, how: say(HOW[method] ?? 'payments.refund-sent.how.other') }
  const options = { variables, dedupeKey: `refund-sent:${refund.id}` }
  if (payer.accountId) await notify(unit, 'payments.refund-sent', { ...options, to: [{ accountId: payer.accountId, address: payer.address }], subject: ['payments.refund', refund.id] })
  else if (payer.address) await notifyAddress(unit, 'payments.refund-sent', { ...options, address: payer.address, record: ['payments.refund', refund.id] })
}
