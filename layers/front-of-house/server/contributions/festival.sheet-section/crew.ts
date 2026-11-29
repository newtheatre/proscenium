// FH-52, the sheet half: who is on shift in a space on a festival day, for its venue-day sheet. A
// shift is there by its own space or its performance's; requests not yet confirmed are left out.
import { all, theatreTimeZone, wordsFrom } from '#kit'
import { dayBounds } from '#modules/core'
import catalogue from '../../../i18n/en-GB.json'

const say = wordsFrom(catalogue)

interface Row { call_at: number, ends_at: number, duty: string, name: string | null, state: string, shadowing: number }

export default {
  label: 'front-of-house.sheet.crew',
  columns: ['front-of-house.sheet.time', 'front-of-house.sheet.duty', 'front-of-house.sheet.person', 'front-of-house.sheet.state'],
  ability: 'front-of-house.shift.view',
  order: 10, // not-policy: its place among the sheet's sections
  async rows(spaceId: string, operatingDay: string) {
    const { start, end } = await dayBounds(operatingDay)
    const rows = await all<Row>(`SELECT s.call_at, s.ends_at, d.name AS duty, coalesce(a.preferred_name, a.name) AS name, x.state, x.shadowing
      FROM front_of_house_shifts s JOIN front_of_house_duties d ON d.id = s.duty_id
        JOIN front_of_house_assignments x ON x.shift_id = s.id LEFT JOIN core_accounts a ON a.id = x.account_id
        LEFT JOIN core_performances p ON p.id = s.performance_id
      WHERE s.state IN ('published', 'completed') AND x.state IN ('confirmed', 'release_requested', 'checked_in', 'worked')
        AND coalesce(s.space_id, p.space_id) = ?1 AND (p.operating_day = ?2 OR (s.performance_id IS NULL AND s.call_at >= ?3 AND s.call_at < ?4))
      ORDER BY s.call_at, d.sort_order, lower(d.name), lower(coalesce(a.preferred_name, a.name))`, spaceId, operatingDay, start, end)
    const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: await theatreTimeZone() }) // not-policy: a sheet's 24-hour clock
    return rows.map(r => [
      `${clock.format(r.call_at)} to ${clock.format(r.ends_at)}`,
      r.shadowing ? say('front-of-house.sheet.shadowing', { duty: r.duty }) : r.duty,
      r.name,
      say(`front-of-house.sheet.states.${r.state}`),
    ])
  },
}
