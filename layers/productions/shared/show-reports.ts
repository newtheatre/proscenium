// Show reports (part 2): the moments a report records, where each came from, and what the screens read.
export const REPORT_TIMING_KINDS = ['half', 'quarter', 'five', 'beginners', 'clearance', 'act-up', 'act-down', 'hold-start', 'hold-end', 'show-stop', 'show-resume'] as const
/** What the report screens record by hand; the first five come with the show call (later). */
export const TYPED_TIMING_KINDS = ['act-up', 'act-down', 'hold-start', 'hold-end', 'show-stop', 'show-resume'] as const
export const REPEATED_KINDS = ['hold-start', 'hold-end'] as const
export const TIMING_SOURCES = ['typed', 'front-of-house', 'show-call'] as const
export const NOTE_KINDS = ['note', 'addendum', 'correction'] as const
export const REPORT_STATES = ['draft', 'submitted'] as const
export const MAX_ACTS = 9 // not-policy: the column's bound, as part 2 sets it

export type TimingKind = typeof REPORT_TIMING_KINDS[number]
export type ReportState = typeof REPORT_STATES[number]

export interface TimingRow { id: string, kind: TimingKind, act: number | null, at: number, source: typeof TIMING_SOURCES[number] }
export interface NoteRow {
  id: string
  kind: 'note' | 'addendum'
  departmentTermId: string | null
  departmentName: string | null
  body: string
  action: boolean
  authorName: string | null
  mine: boolean
  corrected: boolean
  createdAt: number
}
export interface ReportSnapshot { houseCount: number | null, acts: { act: number, minutes: number }[], intervals: { after: number, minutes: number }[], stopped: boolean }
export type SubmitMissing = 'first-act-up' | 'last-act-down'

export interface ReportPerformance { id: string, productionId: string, productionTitle: string, startsAt: number, endsAt: number, day: string, label: string | null, state: string }
export interface ShowReportView {
  performance: ReportPerformance
  report: null | { id: string, state: ReportState, summary: string | null, showStopped: boolean, submittedAt: number | null, distributedAt: number | null, snapshot: ReportSnapshot | null }
  timings: TimingRow[]
  notes: NoteRow[]
  missing: SubmitMissing[]
  next: NextTiming | null
  // PD-49: how many acts the show has, from its first submitted report that ran to the end; null before one.
  acts: number | null
  houseCount: number | null
  departments: { id: string, name: string }[]
  can: { write: boolean, submit: boolean }
}
export interface ReportListRow { performanceId: string, productionId: string, productionTitle: string, startsAt: number, endsAt: number, label: string | null, cancelled: boolean, state: ReportState | 'none', late: boolean, submittedAt: number | null }

/** The next tap; `curtain` marks the last act's down when the show's act count is known. */
export interface NextTiming { kind: 'act-up' | 'act-down', act: number, curtain?: boolean }

/** The next moment a stage manager taps: act 1 up, then down, then the next act up, until the show's last act is down. */
export function nextTiming(timings: Pick<TimingRow, 'kind' | 'act'>[], acts: number | null = null): NextTiming | null {
  const ups = timings.filter(t => t.kind === 'act-up').map(t => t.act ?? 1)
  const downs = new Set(timings.filter(t => t.kind === 'act-down').map(t => t.act ?? 1))
  if (!ups.length) return { kind: 'act-up', act: 1 }
  const last = Math.max(...ups)
  if (!downs.has(last)) return acts === last ? { kind: 'act-down', act: last, curtain: true } : { kind: 'act-down', act: last }
  return last < MAX_ACTS && (acts == null || last < acts) ? { kind: 'act-up', act: last + 1 } : null
}

/** PD-49: the act count from a report that ran to the end. */
export const actsOf = (snapshot: ReportSnapshot | null): number | null => snapshot && !snapshot.stopped && snapshot.acts.length ? snapshot.acts.length : null

/** Part 3 "Submit": act 1 up and the last act down, unless the show was stopped. */
export function missingToSubmit(timings: Pick<TimingRow, 'kind' | 'act'>[]): SubmitMissing[] {
  if (timings.some(t => t.kind === 'show-stop')) return []
  const ups = timings.filter(t => t.kind === 'act-up').map(t => t.act ?? 1)
  const downs = new Set(timings.filter(t => t.kind === 'act-down').map(t => t.act ?? 1))
  const missing: SubmitMissing[] = []
  if (!ups.includes(1)) missing.push('first-act-up')
  if (!ups.length || !downs.has(Math.max(...ups))) missing.push('last-act-down')
  return missing
}

const MINUTE = 60_000 // not-policy: milliseconds in a minute

/** Each act's running time less its holds, and each interval, in whole minutes. */
export function runningTimes(timings: Pick<TimingRow, 'kind' | 'act' | 'at'>[]): Pick<ReportSnapshot, 'acts' | 'intervals'> {
  const at = (kind: string, act: number) => timings.find(t => t.kind === kind && (t.act ?? 1) === act)?.at
  const holds = timings.filter(t => t.kind === 'hold-start').map((start) => {
    const end = timings.filter(t => t.kind === 'hold-end' && t.at >= start.at).sort((a, b) => a.at - b.at)[0]
    return { from: start.at, to: end?.at ?? start.at }
  })
  const acts: ReportSnapshot['acts'] = []
  const intervals: ReportSnapshot['intervals'] = []
  for (let act = 1; act <= MAX_ACTS; act++) {
    const up = at('act-up', act)
    const down = at('act-down', act)
    if (up === undefined || down === undefined) continue
    const held = holds.reduce((sum, h) => sum + Math.max(0, Math.min(h.to, down) - Math.max(h.from, up)), 0)
    acts.push({ act, minutes: Math.round((down - up - held) / MINUTE) })
    const nextUp = at('act-up', act + 1)
    if (nextUp !== undefined) intervals.push({ after: act, minutes: Math.round((nextUp - down) / MINUTE) })
  }
  return { acts, intervals }
}
