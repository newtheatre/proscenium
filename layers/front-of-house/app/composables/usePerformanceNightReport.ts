// The night report in a performance's Reports tab (UI-48): where it stands, its timings and counts, and
// the address that opens it for this viewer, the console's report or else the lead's live one.
import { nightReportCounts, nightTimings } from '../utils/night-report'

interface NightReport {
  state: 'draft' | 'signed_off'
  signedOffBy: string | null
  signedOffAt: number | null
  report: { timings: { kind: string, at: number }[], incidents: unknown[], checklists: { exceptions: unknown[] }[] }
  notes: unknown[]
  names: Record<string, string>
  can: { write: boolean, signOff: boolean }
}

export async function usePerformanceNightReport(performanceId: () => string) {
  const { t } = useT()
  const { dateTime, time } = useDates()
  const opens = useConsoleOpens()
  const { data, status, error, refresh } = await useAPI<NightReport>(() => `/api/front-of-house/performances/${encodeURIComponent(performanceId())}/report`, { key: `front-of-house:report:${performanceId()}` })

  const standing = computed(() => {
    const d = data.value
    if (!d || d.state === 'draft') return t('front-of-house.performance-report.draft')
    return t('front-of-house.performance-report.signed', { name: d.signedOffBy ? d.names[d.signedOffBy] ?? '' : '', when: d.signedOffAt ? dateTime(d.signedOffAt) : '' })
  })
  const counts = computed(() => {
    if (!data.value) return ''
    const c = nightReportCounts(data.value)
    return [
      t('front-of-house.night-reports.incidents', { count: c.incidents }),
      t('front-of-house.night-reports.exceptions', { count: c.problems }),
      t('front-of-house.performance-report.notes', { count: c.notes }),
    ].join(' · ')
  })
  const timings = computed(() => nightTimings(data.value?.report.timings ?? [])
    .map(x => ({ label: t(`front-of-house.timings.${x.kind}`), value: x.at !== undefined ? time(x.at) : t('front-of-house.report.not-recorded') })))
  const badge = computed(() => data.value?.state === 'signed_off'
    ? { tone: 'success' as const, label: t('front-of-house.report-states.signed_off') }
    : { tone: 'warning' as const, label: t('core.states.draft') })
  const reportTo = computed(() => {
    const id = encodeURIComponent(performanceId())
    const inConsole = `/console/front-of-house/night-reports/${id}`
    if (opens(inConsole)) return inConsole
    // Someone who writes it without the console's list is the night's lead: theirs is the live report.
    return data.value?.can.write ? `/live/front-of-house/${id}/report` : undefined
  })
  // Waiting to be signed off by this viewer: opening it is the next thing to do.
  const leads = computed(() => data.value?.state === 'draft' && !!data.value.can.signOff)
  return { data, status, error, refresh, standing, counts, timings, badge, reportTo, leads }
}
