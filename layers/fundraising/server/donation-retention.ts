// Daily (fundraising.retention.donations): a donor's details on a gift go once the retention has passed
// since it was received; a gift claimed for Gift Aid keeps them until the Gift Aid retention has passed
// after its accounting year too (E2). Amounts, funds, dates and Gift Aid status stay (E1).
import { first, nowMs, today, useSetting, type UnitView } from '#kit'
import { financeYearOf } from '#modules/finance'

const DAY = 86400 // not-policy: seconds in a day
const CLEAR = ['donor_name', 'contact_email', 'acknowledge_as', 'message', 'show_amount'].map(c => `${c} = NULL`).join(', ')
// A gift never received (pending or abandoned) dates from when it was made.
const ON = "coalesce(d.received_on, date(d.created_at / 1000, 'unixepoch'))" // not-policy: milliseconds in a second
const YEAR_END = `date((CAST(substr(${ON}, 1, 4) AS INTEGER) + (substr(${ON}, 6) >= ?3)) || '-' || ?3, '-1 day')`
const DUE = `SELECT d.id FROM fundraising_donations d WHERE date(${ON}, '+' || ?1 || ' days') < ?2
  AND (d.gift_aid NOT IN ('claimed', 'adjusted') OR date(${YEAR_END}, '+' || ?4 || ' days') < ?2)
  AND (d.donor_name IS NOT NULL OR d.contact_email IS NOT NULL OR d.acknowledge_as IS NOT NULL OR d.message IS NOT NULL)`

export async function sweepDonations(unit: UnitView): Promise<void> {
  const on = await today()
  const days = async (key: 'fundraising.retention.donations' | 'fundraising.retention.gift-aid') => Math.floor(await useSetting(key) as number / DAY)
  const params = [await days('fundraising.retention.donations'), on, (await financeYearOf(on)).startsOn.slice(5), await days('fundraising.retention.gift-aid')] // not-policy: the month and day of an ISO date
  const count = (await first<{ n: number }>(`SELECT count(*) AS n FROM (${DUE})`, ...params))?.n ?? 0
  if (!count) return
  unit.add({ sql: `UPDATE fundraising_donations SET ${CLEAR}, updated_at = ?5 WHERE id IN (${DUE})`, params: [...params, nowMs()] })
  unit.audit({ action: 'erase', detail: { donorDetails: count } })
}
