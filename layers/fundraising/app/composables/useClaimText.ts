// A Gift Aid claim as the console names it: its number, its state's badge and a line of its figures.
export interface SmallDonations { taxYear: string | null, eligibleMinor: number, buildings: { spaceId: string, eligibleMinor: number }[], capMinor: number, matchingMinor: number, earlierMinor: number, deductedMinor: number, totalMinor: number, topupMinor: number }
export interface ClaimSummary { id: string, number: number, state: 'draft' | 'ready' | 'submitted' | 'paid' | 'cancelled', upTo: string, lineCount: number, claimedMinor: number, currency: string }

const TONES = { draft: 'info', ready: 'warning', submitted: 'info', paid: 'success', cancelled: 'neutral' } as const

export function useClaimText() {
  const { t } = useT()
  const { day } = useDates()
  const { money } = useMoneyText()
  return {
    title: (c: ClaimSummary) => t('fundraising.claim.title', { number: c.number }),
    badge: (c: ClaimSummary) => ({ tone: TONES[c.state], label: t(`fundraising.claim.states.${c.state}`) }),
    line: (c: ClaimSummary) => [t('fundraising.claim.up-to', { date: day(c.upTo) }), t('fundraising.claim.rows', { count: c.lineCount }), money(c.claimedMinor, c.currency)].join(' · '),
  }
}
