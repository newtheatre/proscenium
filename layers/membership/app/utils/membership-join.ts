// What GET /api/membership/schemes says of an open scheme, for the join page and the join form, and
// how a fee is written.

export interface MembershipFee { amountMinor: number, currency: string }

export interface OfferedScheme {
  id: string
  key: string
  name: string
  summary: string | null
  side: 'members' | 'audience'
  joinMode: string
  options: { id: string, name: string, fee: MembershipFee | null }[]
  fee: MembershipFee | null
  requiresPayment: boolean
  online: boolean
  asksFor: string | null
  /** The list sets the end date, so there is no length to choose. */
  endsByList?: boolean
  /** Joining asks the scheme's application form (MEM-12). */
  applicationForm?: boolean
}

/** What renewing a held membership asks, from GET /api/membership/mine. */
export interface MembershipRenewAsks { options: { id: string, name: string, fee: MembershipFee | null }[], fee: MembershipFee | null, asksFor: string | null, endsByList: boolean, online: boolean }

/** The words a scheme's terms are written with, already translated. */
export interface TermsWords { money: (fee: MembershipFee) => string, free: string, noEnd: string }

/** How long a scheme lasts and what it costs, under its name: each length with its price. */
export function schemeTerms(s: OfferedScheme, words: TermsWords): string {
  // A scheme that checks a list is bought where the list is kept, so no fee here is not free.
  const price = (fee: MembershipFee | null) => fee ? words.money(fee) : s.requiresPayment || s.asksFor ? null : words.free
  if (!s.options.length) return [words.noEnd, price(s.fee)].filter(Boolean).join(', ')
  return s.options.map(o => [o.name, price(o.fee ?? (s.options.length === 1 ? s.fee : null))].filter(Boolean).join(', ')).join(' · ')
}

/** The open schemes a page shows: those keys alone when it names some, in the order it names them. */
export function chosenSchemes(schemes: OfferedScheme[], keys: string | undefined): OfferedScheme[] {
  const wanted = (keys ?? '').split(',').map(k => k.trim()).filter(Boolean)
  if (!wanted.length) return schemes
  return wanted.map(k => schemes.find(s => s.key === k)).filter((s): s is OfferedScheme => !!s)
}
