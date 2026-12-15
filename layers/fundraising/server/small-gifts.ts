// SD2: a till gift counts for the Small Donations Scheme when the scheme is on, it is at most the
// limit, it was paid in cash or contactless (Payments says how, PAY-09) and no declaration covers it.
import { useSetting, type UnitView } from '#kit'
import type { PaidWith, Part } from '#modules/payments'

const SMALL: ReadonlySet<PaidWith | undefined> = new Set(['cash', 'contactless'])

export async function settleSmallGift(unit: UnitView, gift: { id: string, channel: string, amount_minor: number }, part: Part, covered: boolean): Promise<void> {
  if (gift.channel !== 'till' || covered || !SMALL.has(part.paidWith)) return
  if (!await useSetting('fundraising.small-donations.enabled')) return
  if (gift.amount_minor > (await useSetting('fundraising.small-donations.limit') as number)) return
  unit.add({ sql: "UPDATE fundraising_donations SET sds_status = 'eligible' WHERE id = ? AND sds_status = 'none'", params: [gift.id] })
}
