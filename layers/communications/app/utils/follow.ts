// How long the notice record waits before reading a notice again every few seconds: null when the
// notice will not change by itself, 0 to start now. A scheduled one is followed from just before it is due.
const LEAD_MS = 60_000 // not-policy: how early the page starts watching a scheduled notice
export function followAfter(state: string, scheduledFor: number | null, now: number): number | null {
  if (state === 'preparing' || state === 'sending') return 0
  if (state !== 'scheduled') return null
  return Math.max(0, (scheduledFor ?? now) - LEAD_MS - now)
}
