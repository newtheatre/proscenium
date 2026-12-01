// C6, FR-29, SD6: gifts that can be claimed but are close to HMRC's deadline: four years after the
// accounting year for Gift Aid, two after the tax year for small donations. A health check says so, and a weekly email tells those who prepare claims.
import { all, localDate, nowMs, today, useSetting, type UnitView } from '#kit'
import { holdersOf, notify } from '#modules/core'
import { claimDeadline, giftAidOn } from './gift-aid'
import { smallDeadline } from './small-donation-years'
import { dayWords } from './words'

export interface NearDeadline { count: number, deadline: string | null }

/** The eligible gifts whose claim deadline falls within the warning, and the soonest deadline. */
export async function nearDeadline(): Promise<NearDeadline> {
  if (!await giftAidOn()) return { count: 0, deadline: null }
  const warning = await useSetting('fundraising.gift-aid.deadline-warning') as number
  const horizon = await localDate(nowMs() + warning * 1000) // not-policy: a duration setting is in seconds
  const near = (status: string) => all<{ receivedOn: string, n: number }>(
    `SELECT received_on AS receivedOn, count(*) AS n FROM fundraising_donations WHERE state = 'received' AND ${status} = 'eligible' GROUP BY received_on ORDER BY received_on`)
  const found: NearDeadline[] = []
  for (const day of await near('gift_aid')) found.push({ count: day.n, deadline: await claimDeadline(day.receivedOn) })
  for (const day of await near('sds_status')) found.push({ count: day.n, deadline: smallDeadline(day.receivedOn) })
  const now = await today()
  const soon = found.filter(f => f.deadline! >= now && f.deadline! <= horizon)
  return { count: soon.reduce((s, f) => s + f.count, 0), deadline: soon.map(f => f.deadline!).sort()[0] ?? null }
}

/** Of these days a gift was received on, those whose Gift Aid deadline has passed (G1). */
export async function pastDeadline(days: readonly string[]): Promise<string[]> {
  const now = await today()
  const out = []
  for (const day of new Set(days)) if (await claimDeadline(day) < now) out.push(day)
  return out
}

/** Weekly: an eligible gift past its deadline is marked too late, so no claim or figure counts it again. */
export async function expireGifts(unit: UnitView): Promise<void> {
  const days = await all<{ day: string }>("SELECT DISTINCT received_on AS day FROM fundraising_donations WHERE state = 'received' AND gift_aid = 'eligible'")
  const expired = await pastDeadline(days.map(d => d.day))
  if (!expired.length) return
  unit.add({
    sql: `UPDATE fundraising_donations SET gift_aid = 'ineligible', gift_aid_reason = 'too-late', updated_at = ?
      WHERE state = 'received' AND gift_aid = 'eligible' AND received_on IN (SELECT value FROM json_each(?))`,
    params: [nowMs(), JSON.stringify(expired)],
  })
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
