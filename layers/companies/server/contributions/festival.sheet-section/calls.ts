// The companies' calls in a space on a festival day, for its venue-day sheet, with each company's
// day-of contact; the phone only for someone who manages contacts (part 4).
import { all, can, theatreTimeZone, useContext, wordsFrom } from '#kit'
import { dayBounds } from '#modules/core'
import catalogue from '../../../i18n/en-GB.json'
import { PERSON } from '../../views'

const say = wordsFrom(catalogue)

interface Row { starts_at: number, ends_at: number, company: string, kind: string, label: string | null, contact: string | null, phone: string | null }

export default {
  label: 'companies.sheet.calls',
  columns: ['companies.sheet.time', 'companies.sheet.company', 'companies.sheet.call', 'companies.sheet.contact', 'companies.sheet.phone'],
  ability: 'companies.engagement.view',
  order: 30, // not-policy: its place among the sheet's sections
  async rows(spaceId: string, operatingDay: string) {
    const { start, end } = await dayBounds(operatingDay)
    const rows = await all<Row>(`SELECT k.starts_at, k.ends_at, coalesce(c.public_name, c.name) AS company, k.kind, k.label, ${PERSON} AS contact, t.day_phone AS phone
      FROM companies_calls k JOIN companies_engagements e ON e.id = k.engagement_id JOIN companies_companies c ON c.id = e.company_id
        LEFT JOIN companies_contacts t ON t.company_id = c.id AND t.ended_at IS NULL AND t.is_primary = 1 LEFT JOIN core_accounts a ON a.id = t.account_id
      WHERE k.space_id = ?1 AND k.starts_at >= ?2 AND k.starts_at < ?3 AND e.state <> 'cancelled'
      ORDER BY k.starts_at, lower(coalesce(c.public_name, c.name))`, spaceId, start, end)
    const phones = (await can(useContext().actor, 'companies.contact.manage')).allowed
    const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: await theatreTimeZone() }) // not-policy: a sheet's 24-hour clock
    return rows.map(r => [
      `${clock.format(r.starts_at)} to ${clock.format(r.ends_at)}`,
      r.company,
      r.kind === 'other' && r.label ? r.label : say(`companies.calls.kinds.${r.kind}`),
      r.contact,
      phones ? r.phone : null,
    ])
  },
}
