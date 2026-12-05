// What Payments knows that stops a period being closed: a till session that opened in the period and
// is still open, and money taken in the period for a payment that could not complete and is not back yet.
import { first } from '#kit'
import type { PeriodCloseCheck } from '#modules/finance'
import { BEING_RETURNED } from '../../keep'

export default {
  async blockers(period) {
    const out: { sentence: string, to?: string }[] = []
    const sessions = await first<{ n: number }>("SELECT count(*) AS n FROM payments_sessions WHERE state <> 'closed' AND opened_at >= ? AND opened_at < ?", period.startsAt, period.endsAt)
    if (sessions?.n) out.push({ sentence: `${sessions.n === 1 ? 'A till session' : `${sessions.n} till sessions`} opened in this period ${sessions.n === 1 ? 'is' : 'are'} still open.`, to: '/console/payments/sessions' })
    const going = await first<{ n: number }>(`SELECT count(*) AS n FROM payments_intents i WHERE ${BEING_RETURNED} AND i.created_at >= ? AND i.created_at < ?`, period.startsAt, period.endsAt)
    if (going?.n) out.push({ sentence: `${going.n === 1 ? 'A payment' : `${going.n} payments`} could not be completed and ${going.n === 1 ? 'its' : 'their'} money has not gone back yet.`, to: '/console/payments/attention' })
    return out
  },
} satisfies PeriodCloseCheck
