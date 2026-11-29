// How a grant application reads in the console: its state as a badge, the money asked, awarded and
// received, and its reports.
export type GrantState = 'planned' | 'drafting' | 'submitted' | 'awarded' | 'declined' | 'withdrawn' | 'closed'
export interface GrantLine {
  id: string
  title: string
  funderName: string
  fundName: string
  state: GrantState
  deadlineAt: number | null
  askedMinor: number | null
  awardedMinor: number | null
  receivedMinor: number
  currency: string
  leadName: string | null
  reportsDue: number
}
export interface Grant extends GrantLine {
  funderCompanyId: string | null
  contactName: string | null
  contactEmail: string | null
  fundId: string
  productionId: string | null
  productionTitle: string | null
  leadId: string
  submittedOn: string | null
  decidedOn: string | null
  conditions: string | null
  reason: string | null
  funderTold: boolean
}
export interface GrantFile { id: string, name: string | null, state: 'pending' | 'ready' | 'rejected', mediaType: string }

export interface GrantReport { id: string, kind: 'interim' | 'final' | 'financial' | 'other', dueOn: string, state: 'due' | 'sent' | 'waived', sentOn: string | null, sentByName: string | null, note: string | null, overdue: boolean }
export interface ReportDue { grantId: string, reportId: string, title: string, kind: GrantReport['kind'], dueOn: string, overdue: boolean }
type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

export const FINISHED_GRANTS: GrantState[] = ['declined', 'withdrawn', 'closed']

export function useGrantText() {
  const { t } = useT()
  const { money } = useMoneyText()
  const { dateTime } = useDates()
  const TONES: Record<GrantState, Tone> = { planned: 'neutral', drafting: 'info', submitted: 'info', awarded: 'success', declined: 'neutral', withdrawn: 'neutral', closed: 'neutral' }
  const amounts = (g: GrantLine) => [
    g.askedMinor !== null ? t('fundraising.grant.asked', { amount: money(g.askedMinor, g.currency) }) : null,
    g.awardedMinor !== null ? t('fundraising.grant.awarded', { amount: money(g.awardedMinor, g.currency) }) : null,
  ].filter(Boolean)
  return {
    state: (g: Pick<GrantLine, 'state'>) => ({ tone: TONES[g.state], label: t(`fundraising.grant.states.${g.state}`) }),
    describe: (g: GrantLine) => [g.funderName, ...amounts(g), g.deadlineAt && !g.askedMinor ? t('fundraising.grant.deadline-on', { date: dateTime(g.deadlineAt) }) : null].filter(Boolean).join(' · '),
    kind: (r: Pick<GrantReport, 'kind'>) => t(`fundraising.grant.report-kinds.${r.kind}`),
  }
}
