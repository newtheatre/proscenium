// What Payments knows that stops a period being closed: a till session that opened in the period and
// is still open, money taken in the period for a payment that could not complete and is not back yet,
// and a refund made in the period whose entries wait for the module that sold it (week review ruling 9).
import { first } from '#kit'
import type { PeriodBounds, PeriodCloseCheck } from '#modules/finance'
import { BEING_RETURNED_TAKEN_BETWEEN } from '../../keep'
import { refundsAwaitingOwner } from '../../refunds'

type Blocker = { sentence: string, to?: string }

async function openSessions(period: PeriodBounds): Promise<Blocker | null> {
  const n = (await first<{ n: number }>("SELECT count(*) AS n FROM payments_sessions WHERE state <> 'closed' AND opened_at >= ? AND opened_at < ?", period.startsAt, period.endsAt))?.n ?? 0
  return n ? { sentence: `${n === 1 ? 'A till session' : `${n} till sessions`} opened in this period ${n === 1 ? 'is' : 'are'} still open.`, to: '/console/payments/sessions' } : null
}

async function beingReturned(period: PeriodBounds): Promise<Blocker | null> {
  const n = (await first<{ n: number }>(`SELECT count(*) AS n FROM payments_intents i WHERE ${BEING_RETURNED_TAKEN_BETWEEN}`, period.startsAt, period.endsAt))?.n ?? 0
  return n ? { sentence: `${n === 1 ? 'A payment' : `${n} payments`} could not be completed and ${n === 1 ? 'its' : 'their'} money has not gone back yet.`, to: '/console/payments/attention' } : null
}

async function refundsWaiting(period: PeriodBounds): Promise<Blocker | null> {
  const n = await refundsAwaitingOwner(period.startsAt, period.endsAt)
  return n ? { sentence: `${n === 1 ? 'A refund' : `${n} refunds`} made in this period ${n === 1 ? 'is' : 'are'} waiting for the module that sold ${n === 1 ? 'it' : 'them'} to be switched on again.`, to: '/console/payments/refunds' } : null
}

export default {
  async blockers(period) {
    return (await Promise.all([openSessions(period), beingReturned(period), refundsWaiting(period)])).filter(b => b !== null)
  },
} satisfies PeriodCloseCheck
