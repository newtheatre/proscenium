// No bar sale has waited for its payment for more than an hour (Bar specification, part 5).
import { first, nowMs } from '#kit'

const HOUR = 3_600_000 // not-policy: the specification's fixed hour, in milliseconds

export default {
  async check() {
    const row = await first<{ n: number }>("SELECT count(*) AS n FROM bar_sales WHERE state = 'awaiting_payment' AND updated_at < ?", nowMs() - HOUR)
    const n = Number(row?.n ?? 0)
    if (n) return { state: 'warning', sentence: `${n === 1 ? 'One bar sale has' : `${n} bar sales have`} been waiting for payment for over an hour.`, remedy: 'Finish or cancel each payment at the till, or check it under Needs attention in Payments.', to: '/console/bar/sales?state=awaiting_payment' }
    return { state: 'ok', sentence: 'No bar sale has been waiting for its payment for long.' }
  },
} satisfies { check: () => Promise<{ state: 'ok' | 'warning' | 'failing', sentence: string, remedy?: string, to?: string }> }
