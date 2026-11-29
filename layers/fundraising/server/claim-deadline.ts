// C6, FR-29: gifts that can be claimed but are close to HMRC's deadline, four years after the end of
// the accounting year they were received in. A health check says so, and a weekly email tells those who prepare claims.
import { all, localDate, nowMs, today, useSetting, type UnitView } from '#kit'
import { holdersOf, notify } from '#modules/core'
import { claimDeadline, giftAidOn } from './gift-aid'
import { dayWords } from './words'

export interface NearDeadline { count: number, deadline: string | null }

/** The eligible gifts whose claim deadline falls within the warning, and the soonest deadline. */
export async function nearDeadline(): Promise<NearDeadline> {
  if (!await giftAidOn()) return { count: 0, deadline: null }
  const warning = await useSetting('fundraising.gift-aid.deadline-warning') as number
  const horizon = await localDate(nowMs() + warning * 1000) // not-policy: a duration setting is in seconds
  const days = await all<{ receivedOn: string, n: number }>(
    "SELECT received_on AS receivedOn, count(*) AS n FROM fundraising_donations WHERE state = 'received' AND gift_aid = 'eligible' GROUP BY received_on ORDER BY received_on")
  let count = 0
  let deadline: string | null = null
  for (const day of days) {
    const by = await claimDeadline(day.receivedOn)
    if (by > horizon) break
    deadline ??= by
    count += day.n
  }
  return { count, deadline }
}

/** Weekly: tells those who prepare claims, once a week, while any gift is near its deadline. */
export async function warnOfDeadline(unit: UnitView): Promise<void> {
  const near = await nearDeadline()
  if (!near.count) return
  const to = await holdersOf('fundraising.claim.prepare')
  if (!to.length) return
  const variables = { count: String(near.count), date: await dayWords(near.deadline!) }
  await notify(unit, 'fundraising.claim-deadline-near', { to, variables, dedupeKey: `claim-deadline:${await today()}` })
}
