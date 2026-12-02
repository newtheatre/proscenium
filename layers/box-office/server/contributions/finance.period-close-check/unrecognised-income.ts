// What Box office knows that stops a period being closed: a performance that took place in it whose
// ticket money is still deferred, because the daily task has not yet moved it to income. It also
// warns of ticket money held for a cancelled performance, which no task moves, until it is refunded or kept.
import { momentInWords } from '#kit'
import type { PeriodCloseCheck } from '#modules/finance'
import { heldForCancelled } from '../../held'
import { sayMoney } from '../../orders'
import { unrecognised } from '../../recognition'

export default {
  async blockers(period) {
    const waiting = await unrecognised({ from: period.startsAt, to: period.endsAt })
    if (!waiting.length) return []
    return [{
      sentence: waiting.length === 1
        ? 'A performance in this period has taken place and its ticket income has not been recognised yet.'
        : `${waiting.length} performances in this period have taken place and their ticket income has not been recognised yet.`,
    }]
  },
  async warnings(period) {
    const out: { sentence: string, to?: string }[] = []
    for (const held of await heldForCancelled(period.endsAt)) {
      out.push({
        sentence: `The performance on ${await momentInWords(held.startsAt)} was cancelled and ${await sayMoney(held.heldMinor, held.currency)} paid for it is still held. Refund it or keep it as ticket income.`,
        to: `/console/box-office/performances/${held.performanceId}`,
      })
    }
    return out
  },
} satisfies PeriodCloseCheck
