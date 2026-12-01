// No outlet has been trading for more than a day without being closed (Bar specification, part 5).
import { first, nowMs } from '#kit'

const DAY = 86_400_000 // not-policy: the specification's fixed day, in milliseconds

export default {
  async check() {
    const row = await first<{ n: number }>("SELECT count(*) AS n FROM bar_openings WHERE state = 'open' AND opened_at < ?", nowMs() - DAY)
    const n = Number(row?.n ?? 0)
    if (n) return { state: 'warning', sentence: `${n === 1 ? 'One bar outlet has' : `${n} bar outlets have`} been open for more than a day.`, remedy: 'Close each one under Bar sales, so the next night\'s takings are counted on their own.', to: '/console/bar/sales' }
    return { state: 'ok', sentence: 'No bar outlet has been left open for more than a day.' }
  },
} satisfies { check: () => Promise<{ state: 'ok' | 'warning' | 'failing', sentence: string, remedy?: string, to?: string }> }
