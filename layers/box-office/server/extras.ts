// What rode with an order's payment beside its tickets (payments.checkout-extra), such as a gift: the
// lines its basket, its page and its email show, as each extra words them.
import { z } from 'zod'
import { useSetting } from '#kit'
import { extraLines, intentStatus } from '#modules/payments'

/** The buyer's choice of the extras offered, each as its component sent it; the extra checks its own input. */
export const extrasInput = z.array(z.object({ extra: z.string().min(1).max(80), input: z.unknown() }).strict()).max(8) // not-policy: shape bounds

export interface ExtraLine { label: string, amountMinor: number }

export async function extrasOn(intentId: string | null): Promise<ExtraLine[]> {
  const status = intentId ? await intentStatus(intentId) : null
  return status ? extraLines(status.parts.filter(p => p.owner.module !== 'box-office')) : []
}

/** A sentence each for the email, such as "Thank you for your gift to General fund: £5.00."; a space for none, as no variable may be empty. */
export async function extrasWords(extras: ExtraLine[], currency: string): Promise<string> {
  if (!extras.length) return ' '
  const locale = (await useSetting('core.locale.language') as string | null) ?? 'en-GB'
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency })
  return extras.map(e => `${e.label}: ${money.format(e.amountMinor / 100)}.`).join(' ') // not-policy: minor units to units
}
