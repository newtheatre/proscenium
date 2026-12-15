// How a sponsorship reads in the console: its state as a badge, what it covers, its term and what
// the sponsor gives.
export type SponsorshipState = 'proposed' | 'agreed' | 'active' | 'ended' | 'lapsed' | 'withdrawn'
export interface SponsorshipLine {
  id: string
  sponsorName: string
  level: string | null
  covers: 'theatre' | 'season' | 'production'
  coversName: string | null
  amountMinor: number
  inKind: string | null
  currency: string
  startsOn: string
  endsOn: string
  state: SponsorshipState
  benefits: number
  delivered: number
  overdue: number
}
export interface Sponsorship extends SponsorshipLine {
  contactName: string | null
  contactEmail: string | null
  levelTermId: string | null
  seasonId: string | null
  productionId: string | null
  acknowledge: boolean
  link: string | null
  lookedAfterBy: string | null
  lookedAfterName: string | null
  note: string | null
  renewalOfId: string | null
  renewedById: string | null
  invoiceId: string | null
  receivedMinor: number
  companyId: string | null
  companyName: string | null
  logoFileId: string | null
  withdrawReason: string | null
}
export interface Benefit { id: string, kindTermId: string, kind: string, detail: string | null, quantity: number, dueOn: string | null, deliveredAt: number | null, deliveredByName: string | null }
export interface SponsorshipOptions { seasons: { id: string, name: string }[], levels: { id: string, label: string }[], benefitKinds: { id: string, label: string }[], companies: { id: string, title: string }[] }
export interface PublicSponsor { id: string, name: string, link: string | null, logoUrl: string | null, logoAlt: string | null }
type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

export function useSponsorshipText() {
  const { t } = useT()
  const { money } = useMoneyText()
  const { day } = useDates()
  const TONES: Record<SponsorshipState, Tone> = { proposed: 'neutral', agreed: 'info', active: 'success', ended: 'neutral', lapsed: 'warning', withdrawn: 'neutral' }
  return {
    state: (s: Pick<SponsorshipLine, 'state'>) => ({ tone: TONES[s.state], label: t(`fundraising.sponsorship.states.${s.state}`) }),
    covers: (s: Pick<SponsorshipLine, 'covers' | 'coversName'>) => s.covers === 'theatre' ? t('fundraising.sponsorship.covers.theatre') : s.coversName ?? t(`fundraising.sponsorship.covers.${s.covers}`),
    term: (s: Pick<SponsorshipLine, 'startsOn' | 'endsOn'>) => t('fundraising.sponsorship.term-dates', { from: day(s.startsOn), to: day(s.endsOn) }),
    gives: (s: Pick<SponsorshipLine, 'amountMinor' | 'inKind' | 'currency'>) => [s.amountMinor ? money(s.amountMinor, s.currency) : null, s.inKind].filter(Boolean).join(' + ') || t('fundraising.sponsorship.nothing-yet'),
    benefits: (s: Pick<SponsorshipLine, 'benefits' | 'delivered'>) => t('fundraising.sponsorship.benefits-delivered', { delivered: s.delivered, count: s.benefits }),
  }
}

/** The choices a sponsorship's forms offer, fetched the first time a form opens. */
export async function useSponsorshipOptions() {
  const { data, execute } = await useAPI<SponsorshipOptions>('/api/fundraising/sponsorships/options', { key: 'fundraising:sponsorship-options', immediate: false })
  return { options: data, load: () => { if (!data.value) void execute() } }
}
