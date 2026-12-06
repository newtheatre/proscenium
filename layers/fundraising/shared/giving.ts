// What the donor's pages and a person's Giving tab both work out from a donor's gifts and declarations.

export interface DeclarationLike { kind: string, endsOn: string | null }
export interface GiftLike { state: string, currency: string, amountMinor: number, refundedMinor: number }
export interface ListingLike { listNames: boolean, listAmounts: 'none' | 'band' | 'exact' }

/** The enduring declaration still in force on `today`, which covers every gift the donor makes. */
export function declarationInForce<T extends DeclarationLike>(declarations: readonly T[], today: string): T | undefined {
  return declarations.find(d => d.kind === 'enduring' && (!d.endsOn || d.endsOn > today))
}

/** Given in all, after refunds, in minor units; none when the gifts are in more than one currency. */
export function givenInAll(gifts: readonly GiftLike[]): { minor: number, currency: string } | undefined {
  const kept = gifts.filter(g => g.state === 'received' || g.state === 'refunded')
  const currency = kept[0]?.currency
  if (!currency || kept.some(g => g.currency !== currency)) return undefined
  return { minor: kept.reduce((sum, g) => sum + g.amountMinor - g.refundedMinor, 0), currency }
}

/** A public name is asked for only on a campaign that lists donors (K3); its amount only where amounts show too. */
export function publicThanks(campaign: ListingLike | null | undefined, name: string): { asksName: boolean, mayShowAmount: boolean } {
  const asksName = !!campaign?.listNames
  return { asksName, mayShowAmount: asksName && campaign!.listAmounts !== 'none' && !!name.trim() }
}

/** P3: the amount a link to Give starts on (`?amount=` in pence): its amount button, or Other with it typed in. */
export function startingAmount(raw: string | undefined, presets: readonly number[]): { amountMinor: number | null, other: boolean } {
  const amountMinor = raw && /^\d{1,9}$/.test(raw) ? Number(raw) : 0
  if (!amountMinor) return { amountMinor: null, other: false }
  return { amountMinor, other: !presets.includes(amountMinor) }
}

/** P4: where "Try again" after a payment that did not complete goes: Give for the same appeal, or the same fund. */
export function giveAgainPath(gift: { fundId: string, campaignSlug: string | null }): string {
  return gift.campaignSlug ? `/support/give?campaign=${encodeURIComponent(gift.campaignSlug)}` : `/support/give?fund=${encodeURIComponent(gift.fundId)}`
}
