// What Elections' routes answer, as the screens read it (docs/specs/elections/12-as-built.md).
import type { ElectionState, LogAction, OfficialRole } from './elections'

export interface ElectionView {
  id: string
  title: string
  notice: string | null
  state: ElectionState
  noticeAt: number | null
  nominationsOpenAt: number | null
  nominationsCloseAt: number | null
  votingOpensAt: number
  votingClosesAt: number
  meetingAt: number | null
  paperEntryDoneAt: number | null
  quorumKind: 'none' | 'count' | 'share'
  quorumValue: number | null
  receipts: boolean
  resultsAudience: 'members' | 'public'
  cancelledReason: string | null
  eligibleAtClose: number | null
}

export interface Turnout { voted: number, entitled: number | null }

export interface ElectionListing { elections: (ElectionView & { turnout: Turnout | null })[], mayManage: boolean }

export interface ContestView {
  id: string
  kind: 'seats' | 'motion'
  title: string
  motionText: string | null
  seats: number
  method: string
  threshold: 'majority' | 'two-thirds' | 'three-quarters' | null
  voting: 'ballot' | 'show-of-hands'
  includeRon: boolean
  withdrawnAt: number | null
  /** EL-26: the post the contest fills, through elections.subject; null for a position in words. */
  subjectRef: string | null
  subject: SubjectLabel | null
}

export interface SubjectLabel { label: string, href?: string }

export interface SubjectOptionView { ref: string, label: string, kind: string, kindLabel: string, seats: number, candidateRefs: string[], term: { from: string, to: string | null } | null }

export interface OfficialView { id: string, accountId: string, role: OfficialRole, endedAt: number | null, name: string }

export interface ElectionConsole {
  election: ElectionView
  contests: ContestView[]
  officials: OfficialView[]
  mayManage: boolean
  mayRun: boolean
  mayCheckIn: boolean
  turnout: (Turnout & { at: 'now' | 'close' | null }) | null
}

export type NominationState = 'draft' | 'awaiting-acceptance' | 'awaiting-support' | 'submitted' | 'valid' | 'rejected' | 'withdrawn'

export interface NominationView {
  id: string
  contestId: string
  ballotName: string
  manifesto: string | null
  state: NominationState
  rejectionReason: string | null
  name: string
}

export interface MyNomination extends Omit<NominationView, 'name'> { electionId: string, contest: string, election: string }

export interface Candidate { id: string, ballotName: string, manifesto: string | null }

export interface ElectionPage {
  election: Pick<ElectionView, 'id' | 'title' | 'notice' | 'state' | 'nominationsOpenAt' | 'nominationsCloseAt' | 'votingOpensAt' | 'votingClosesAt'>
  contests: (Pick<ContestView, 'id' | 'kind' | 'title' | 'motionText' | 'seats'> & { candidates: Candidate[] })[]
}

export interface PaperContest {
  contestId: string
  kind: 'seats' | 'motion'
  title: string
  motionText: string | null
  method: string
  seats: number
  options: string[]
  candidates: { id: string, ballotName: string }[]
}

export interface Paper { contests: PaperContest[], receipts: boolean }

export interface TieNeeded { stage: number, among: string[], purpose: 'elect' | 'exclude' | 'surplus' }

export interface CountStage {
  stage: number
  kind: string
  of?: string
  totals: Record<string, number>
  transfers?: Record<string, number>
  nonTransferable?: number
  lostToFractions?: number
  elected?: string[]
  excluded?: string[]
}

export interface CountView {
  id: string
  method: string
  methodVersion: string
  ballots: number
  blank: number
  invalid: number
  quota: number | null
  stages: CountStage[]
  outcome: { elected: string[], unfilled: number, carried?: boolean }
  names: Record<string, string>
  countedAt: number
}

export interface ContestResult {
  contestId: string
  title: string
  kind: 'seats' | 'motion'
  seats: number
  state: 'provisional' | 'final' | 'void'
  elected: { id: string, ballotName: string, former?: true }[]
  unfilled: number
  carried: boolean | null
  quorate: boolean
  voidReason: string | null
  resultId: string
  /** EL-26: whether the result has started the winners' terms in its subject. */
  applied: boolean
  subject: SubjectLabel | null
}

export interface Results { state: ElectionState, results: ContestResult[], turnout: number | null, eligible: number | null }

export interface LogEntry { id: string, action: LogAction, figures: Record<string, number | string | null>, actorRole: OfficialRole | 'system' | null, at: number }

export interface DeskContest {
  id: string
  title: string
  kind: 'seats' | 'motion'
  voting: 'ballot' | 'show-of-hands'
  papersEntered: number
  tally: { for: number, against: number, abstain: number } | null
  paper: PaperContest | null
}

/** Screen 15: the meeting desk's figures and contests (EL-27 to EL-29). */
export interface DeskView {
  election: { id: string, title: string, state: ElectionState, votingClosesAt: number, meetingAt: number | null, paperEntryDoneAt: number | null }
  turnout: { voted: number, inPerson: number, entitled: number | null }
  contests: DeskContest[]
}

export type DeskStanding = { accountId: string, name: string } & (
  { standing: 'may-vote' } | { standing: 'voted', channel: 'online' | 'in-person' } | { standing: 'not-entitled', reason: string }
)
