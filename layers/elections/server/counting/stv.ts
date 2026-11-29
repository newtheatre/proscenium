// Scottish STV, as in the Scottish Local Government Elections Order 2007 (C2): a Droop quota, surpluses
// transferred from the last parcel at a fractional value truncated to five places, the lowest excluded.
import type { CountBallot, CountContest, CountResult, TieDraw } from '../points/method'
import { lot, lotLoser, NeedTie } from './ties'

const UNIT = 100_000 // not-policy: one vote in hundred-thousandths, the Order's five decimal places

interface Paper { prefs: string[], at: number, value: number }
interface Option { status: 'continuing' | 'elected' | 'excluded', votes: number, parcels: Paper[][], surplusDone: boolean }
export interface StvStage {
  stage: number
  kind: 'first' | 'surplus' | 'exclusion' | 'filled'
  of?: string
  totals: Record<string, number>
  transfers: Record<string, number>
  nonTransferable: number
  lostToFractions: number
  elected: string[]
  excluded: string[]
}

class Count {
  readonly options = new Map<string, Option>()
  readonly stages: StvStage[] = []
  readonly elected: string[] = []
  readonly quota: number

  constructor(private readonly ballots: CountBallot[], private readonly contest: CountContest, private readonly ties: TieDraw[]) {
    for (const id of contest.options) this.options.set(id, { status: contest.excluded.includes(id) ? 'excluded' : 'continuing', votes: 0, parcels: [], surplusDone: false })
    const valid = ballots.filter(b => !b.spoilt && b.choices.length).length
    this.quota = (Math.floor(valid / (contest.seats + 1)) + 1) * UNIT
  }

  private continuing(): string[] {
    return [...this.options].filter(([, o]) => o.status === 'continuing').map(([id]) => id)
  }

  private votes(id: string): number {
    return this.options.get(id)!.votes
  }

  /** The paper's next preference for a continuing option, moving past the rest. */
  private next(paper: Paper): string | null {
    while (paper.at < paper.prefs.length && this.options.get(paper.prefs[paper.at]!)?.status !== 'continuing') paper.at++
    return paper.prefs[paper.at] ?? null
  }

  /** Each paper to its next continuing preference, one new parcel per recipient; what stays is non-transferable. */
  private place(papers: Paper[], stage: Omit<StvStage, 'totals' | 'elected'>): void {
    const parcels = new Map<string, Paper[]>()
    for (const paper of papers) {
      const to = this.next(paper)
      if (!to) {
        stage.nonTransferable += paper.value
        continue
      }
      parcels.set(to, [...(parcels.get(to) ?? []), paper])
      stage.transfers[to] = (stage.transfers[to] ?? 0) + paper.value
    }
    for (const [id, parcel] of parcels) {
      const option = this.options.get(id)!
      option.parcels.push(parcel)
      option.votes += parcel.reduce((n, p) => n + p.value, 0)
    }
  }

  private record(stage: Omit<StvStage, 'totals' | 'elected'>): StvStage {
    const totals = Object.fromEntries([...this.options].map(([id, o]) => [id, o.votes]))
    const done = { ...stage, totals, elected: [] as string[] }
    this.stages.push(done)
    return done
  }

  private blank(kind: StvStage['kind'], of?: string): Omit<StvStage, 'totals' | 'elected'> {
    return { stage: this.stages.length + 1, kind, of, transfers: {}, nonTransferable: 0, lostToFractions: 0, excluded: [] }
  }

  /** The earliest stage at which tied options differed decides; `pick` says whether more or fewer wins. */
  private backward(tied: string[], pick: 'max' | 'min'): string[] {
    let left = [...tied].sort()
    for (const stage of this.stages) {
      const values = left.map(id => stage.totals[id] ?? 0)
      const best = pick === 'max' ? Math.max(...values) : Math.min(...values)
      left = left.filter((_, i) => values[i] === best)
      if (left.length === 1) break
    }
    return left
  }

  private electReached(stage: StvStage): void {
    const reached = this.continuing().filter(id => this.votes(id) >= this.quota)
    reached.sort((a, b) => this.votes(b) - this.votes(a) || (this.backward([a, b], 'max')[0] === a ? -1 : 1))
    for (const id of reached.slice(0, this.contest.seats - this.elected.length)) this.elect(id, stage)
  }

  private elect(id: string, stage: StvStage): void {
    this.options.get(id)!.status = 'elected'
    this.elected.push(id)
    stage.elected.push(id)
  }

  first(): void {
    const papers = this.ballots.filter(b => !b.spoilt && b.choices.length).map(b => ({ prefs: b.choices, at: 0, value: UNIT }))
    const stage = this.blank('first')
    this.place(papers, stage)
    this.electReached(this.record(stage))
  }

  /** Rule 48: the largest surplus, from the candidate's last parcel, at value times surplus over the parcel's value. */
  private transferSurplus(id: string): void {
    const option = this.options.get(id)!
    const surplus = option.votes - this.quota
    const parcel = option.parcels.at(-1) ?? []
    const parcelValue = parcel.reduce((n, p) => n + p.value, 0)
    const stage = this.blank('surplus', id)
    let moved = 0
    for (const paper of parcel) {
      paper.value = Math.floor(paper.value * surplus / parcelValue)
      moved += paper.value
    }
    stage.lostToFractions = surplus - moved
    option.votes = this.quota
    option.surplusDone = true
    this.place(parcel, stage)
    this.electReached(this.record(stage))
  }

  /** Rule 49: the lowest continuing candidate goes, and all their papers move at the value received, in one stage. */
  private exclude(id: string): void {
    const option = this.options.get(id)!
    const stage = this.blank('exclusion', id)
    stage.excluded.push(id)
    option.status = 'excluded'
    option.votes = 0
    this.place(option.parcels.flat(), stage)
    this.electReached(this.record(stage))
  }

  private pendingSurplus(): string[] {
    return this.elected.filter(id => !this.options.get(id)!.surplusDone && this.votes(id) > this.quota)
  }

  /** Rule 51: the last vacancies are filled when the continuing are no more than them, or one leads beyond reach. */
  private fillsLast(): string[] | null {
    const remaining = this.contest.seats - this.elected.length
    const left = this.continuing()
    if (left.length <= remaining) return left.sort((a, b) => this.votes(b) - this.votes(a) || a.localeCompare(b))
    if (remaining !== 1) return null
    const unsent = this.pendingSurplus().reduce((n, id) => n + this.votes(id) - this.quota, 0)
    const total = left.reduce((n, id) => n + this.votes(id), 0)
    const leaders = left.filter(id => this.votes(id) >= total - this.votes(id) + unsent)
    return leaders.length === 1 ? leaders : null
  }

  step(): boolean {
    if (this.elected.length >= this.contest.seats) return false
    const last = this.fillsLast()
    if (last) {
      const stage = this.record(this.blank('filled'))
      for (const id of last) this.elect(id, stage)
      return false
    }
    const pending = this.pendingSurplus()
    if (pending.length) {
      const largest = Math.max(...pending.map(id => this.votes(id)))
      const tied = this.backward(pending.filter(id => this.votes(id) === largest), 'max')
      this.transferSurplus(tied.length === 1 ? tied[0]! : lot(this.ties, { stage: this.stages.length + 1, among: tied, purpose: 'surplus' }))
      return true
    }
    const left = this.continuing()
    const lowest = Math.min(...left.map(id => this.votes(id)))
    const tied = this.backward(left.filter(id => this.votes(id) === lowest), 'min')
    this.exclude(tied.length === 1 ? tied[0]! : lotLoser(this.ties, { stage: this.stages.length + 1, among: tied, purpose: 'exclude' }))
    return true
  }
}

export function countStv(ballots: CountBallot[], contest: CountContest, ties: TieDraw[]): CountResult {
  const count = new Count(ballots, contest, ties)
  const result = (): CountResult => ({ stages: count.stages as unknown as Record<string, unknown>[], quota: count.quota, outcome: { elected: [...count.elected], unfilled: 0 } })
  try {
    count.first()
    while (count.step());
  }
  catch (error) {
    if (error instanceof NeedTie) return { ...result(), tieNeeded: error.tie }
    throw error
  }
  return result()
}
