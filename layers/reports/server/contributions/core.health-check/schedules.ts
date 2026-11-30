// REP-29: a schedule paused by three failed runs sends nothing until someone looks, and a copy queued
// for over an hour means the bulk lane is not getting to it.
import { first, nowMs } from '#kit'

const HOUR = 3_600_000 // not-policy: the spec's "queued for over an hour", in milliseconds

export default {
  async check() {
    const failed = (await first<{ n: number }>("SELECT count(*) AS n FROM reports_schedules WHERE state = 'paused' AND paused_reason = 'failed-three-times'"))?.n ?? 0
    const waiting = (await first<{ n: number }>("SELECT count(*) AS n FROM reports_runs WHERE state = 'queued' AND created_at < ?", nowMs() - HOUR))?.n ?? 0
    const lines = [
      failed ? `${failed === 1 ? '1 schedule has' : `${failed} schedules have`} stopped after three failed runs.` : null,
      waiting ? `${waiting === 1 ? '1 copy has' : `${waiting} copies have`} waited over an hour to be made.` : null,
    ].filter(Boolean)
    if (!lines.length) return { state: 'ok' as const, sentence: 'Scheduled reports are running and copies are being made.' }
    return { state: 'warning' as const, sentence: lines.join(' '), remedy: 'Open Reports > Schedules to resume or end a stopped schedule, and check the scheduled jobs under Site admin.' }
  },
}
