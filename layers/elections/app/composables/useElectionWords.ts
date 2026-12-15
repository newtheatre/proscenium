// How Elections' screens name things: states with their tones, methods and roles, and a refusal in
// the words of the specification's "Copy that matters" rather than the server's code.
import type { ElectionState } from '../../shared/elections'
import type { NominationState, PaperContest, SupporterLine } from '../../shared/views'

export type ElectionsRefusal = ReturnType<typeof toRefusal>
type Tone = 'success' | 'warning' | 'danger' | 'info' | 'neutral'

const ELECTION_TONES: Record<ElectionState, Tone> = {
  draft: 'neutral', scheduled: 'info', nominations: 'info', candidates: 'info', voting: 'warning', closed: 'warning', declared: 'success', final: 'success', cancelled: 'danger',
}
const NOMINATION_TONES: Record<NominationState, Tone> = {
  'draft': 'neutral', 'awaiting-acceptance': 'info', 'awaiting-support': 'info', 'submitted': 'warning', 'valid': 'success', 'rejected': 'danger', 'withdrawn': 'neutral',
}
// The source's own reason follows these, as the specification asks for "Not on the register".
const WITH_REASON = ['elections.not-entitled', 'elections.nomination.not-eligible']

export function useElectionWords() {
  const { t, te } = useT()

  const electionStatus = (state: ElectionState) => ({ tone: ELECTION_TONES[state], label: t(`elections.states.${state}`) })
  const nominationStatus = (state: NominationState) => ({ tone: NOMINATION_TONES[state], label: t(`elections.nomination-states.${state}`) })
  const methodLabel = (method: string) => te(`elections.methods.${method}`) ? t(`elections.methods.${method}`) : method

  /** A choice on the paper by its words: RON, a motion's answer, or a candidate, marked when they withdrew (N7). */
  function optionName(contest: PaperContest, id: string): string {
    if (id === 'ron') return t('elections.ballot.ron-short')
    if (['yes', 'no', 'abstain'].includes(id)) return t(`elections.ballot.answers.${id}`)
    const candidate = contest.candidates.find(c => c.id === id)
    if (!candidate) return id
    return candidate.withdrawn ? t('elections.ballot.withdrawn', { name: candidate.ballotName }) : candidate.ballotName
  }

  /** Who was asked to support a nomination and how each answered, in one line; empty when nobody was. */
  function supportersLine(lines: SupporterLine[]): string {
    return lines.map(l => t(`elections.support.line.${l.state}`, { name: l.name, kind: t(`elections.support.kinds.${l.kind}`) })).join(', ')
  }

  /** A failed request as a refusal, worded from the catalogue where the code has words of its own. */
  function refusalOf(error: unknown): ElectionsRefusal {
    const refusal = toRefusal(error)
    const key = `elections.refusals.${refusal.code.replace(/^elections\./, '')}`
    if (!refusal.code.startsWith('elections.') || !te(key)) return refusal
    return { ...refusal, reason: t(key), remedy: WITH_REASON.includes(refusal.code) ? refusal.reason : refusal.remedy }
  }

  return { electionStatus, nominationStatus, methodLabel, optionName, supportersLine, refusalOf }
}
