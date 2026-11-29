// Extras at online checkout (payments.checkout-extra): what other modules offer in an owner's payment,
// their lines for the basket, their parts prepared in the batch that creates the intent, and their
// lines for the owner's confirmation. An owner never offers an extra in its own checkout.
import { Refusal, usePoint, type UnitView } from '#kit'
import type { CheckoutContext, CheckoutExtra, CheckoutOffer } from './points/checkout-extra'
import type { PartInput } from './intents'
import { asOwner } from './as-owner'

/** What the buyer chose of one extra, as its component sent it. */
export interface ExtraInput { extra: string, input: unknown }

interface Contributor { id: string, module: string, value: CheckoutExtra }

async function contributors(owner: string): Promise<Contributor[]> {
  return (await usePoint<CheckoutExtra>('payments.checkout-extra'))
    .filter(c => c.module !== owner)
    .map(c => ({ id: c.id, module: c.module, value: asOwner(c.module, c.value) }))
}

/** The extras offered in this payment, in order. Reads only. */
export async function checkoutOffers(context: CheckoutContext): Promise<(CheckoutOffer & { extra: string })[]> {
  const out = []
  for (const c of await contributors(context.owner.module)) {
    const offer = await c.value.offer(context)
    if (offer) out.push({ ...offer, extra: c.id })
  }
  return out.sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
}

async function chosen(context: CheckoutContext, extras: ExtraInput[]): Promise<{ c: Contributor, input: unknown }[]> {
  const mine = new Map((await contributors(context.owner.module)).map(c => [c.id, c]))
  if (new Set(extras.map(e => e.extra)).size !== extras.length) throw new Refusal('payments.checkout-extra.twice', 'Each extra is sent once.', { status: 422 })
  return extras.map((e) => {
    const c = mine.get(e.extra)
    if (!c) throw new Refusal('payments.checkout-extra.gone', 'Something added to this payment is no longer offered.', { status: 409, remedy: 'Remove it and try again.' })
    return { c, input: e.input }
  })
}

/** The chosen extras' lines and what they add, for the basket and the total the buyer sees. Reads only. */
export async function extrasSummary(context: CheckoutContext, extras: ExtraInput[]): Promise<{ lines: { extra: string, label: string, amountMinor: number }[], amountMinor: number }> {
  const lines = []
  for (const { c, input } of await chosen(context, extras)) {
    const line = await c.value.summary(input, context)
    if (line) lines.push({ extra: c.id, ...line })
  }
  return { lines, amountMinor: lines.reduce((sum, l) => sum + l.amountMinor, 0) }
}

/** Each chosen extra's part, prepared in the owner's unit; an extra the buyer left empty adds none. */
export async function prepareExtras(unit: UnitView, context: CheckoutContext, extras: ExtraInput[]): Promise<{ part: PartInput, c: Contributor }[]> {
  const out = []
  for (const { c, input } of await chosen(context, extras)) {
    const part = await c.value.prepare(unit, input, context)
    if (part) out.push({ part, c })
  }
  return out
}

export async function attachExtras(unit: UnitView, prepared: { part: PartInput, c: Contributor }[], intentId: string): Promise<void> {
  for (const { part, c } of prepared) await c.value.attach?.(unit, part.owner.record, intentId)
}

/** The extras' lines for an owner's confirmation page and email, from the parts of its intent. Reads only. */
export async function extraLines(parts: { owner: { module: string, record: string } }[]): Promise<{ label: string, amountMinor: number }[]> {
  const byModule = new Map((await usePoint<CheckoutExtra>('payments.checkout-extra')).map(c => [c.module, asOwner(c.module, c.value)]))
  const out = []
  for (const p of parts) {
    const line = await byModule.get(p.owner.module)?.confirmationLine(p.owner.record)
    if (line) out.push(line)
  }
  return out
}
