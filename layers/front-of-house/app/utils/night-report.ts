// What a night report shows of its timings and counts, the same on its own page and on the
// performance's Reports tab (UI-48).
const TIMINGS = ['house_open', 'curtain_up', 'interval_start', 'interval_end', 'curtain_down', 'house_clear'] as const
export type NightTiming = typeof TIMINGS[number]

/** Every timing: the four that bound the night always, the interval's two when either was recorded. */
export function nightTimings(recorded: { kind: string, at: number }[]): { kind: NightTiming, at: number | undefined }[] {
  const at = (kind: string) => recorded.find(x => x.kind === kind)?.at
  const interval = at('interval_start') !== undefined || at('interval_end') !== undefined
  return TIMINGS.filter(kind => interval || !kind.startsWith('interval')).map(kind => ({ kind, at: at(kind) }))
}

export function nightReportCounts(report: { report: { incidents: unknown[], checklists: { exceptions: unknown[] }[] }, notes: unknown[] }): { incidents: number, problems: number, notes: number } {
  return {
    incidents: report.report.incidents.length,
    problems: report.report.checklists.reduce((sum, c) => sum + c.exceptions.length, 0),
    notes: report.notes.length,
  }
}
