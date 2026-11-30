// CO-14: Spaces shows which hire a room booking is for, and warns before a confirmed hire's booking
// is moved, cancelled or moved aside. The company is named only to someone who may see the hire.
import { all, can, wordsFrom, type Actor } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import catalogue from '../../../i18n/en-GB.json'

const say = wordsFrom(catalogue)

interface Row { bookingId: string, engagementId: string, title: string, state: string, company: string, contact: number }

export default {
  async links(ids: string[], actor: Actor) {
    const rows = await all<Row>(`SELECT hb.booking_id AS bookingId, e.id AS engagementId, e.title, e.state, c.name AS company,
        EXISTS (SELECT 1 FROM companies_contacts k WHERE k.company_id = c.id AND k.ended_at IS NULL AND k.account_id IN (${accountScopeSql('?2')})) AS contact
      FROM companies_hire_bookings hb JOIN companies_engagements e ON e.id = hb.engagement_id JOIN companies_companies c ON c.id = e.company_id
      WHERE hb.booking_id IN (SELECT value FROM json_each(?1))`, JSON.stringify(ids), actor.accountId ?? '')
    return Promise.all(rows.map(async (r) => {
      const staff = (await can(actor, 'companies.engagement.view', ['companies.engagement', r.engagementId])).allowed
      const named = staff || !!r.contact
      return {
        bookingId: r.bookingId,
        what: named ? say('companies.booking-link.hire', { company: r.company, title: r.title }) : say('companies.booking-link.a-hire'),
        to: staff ? `/console/companies/engagements/${r.engagementId}` : r.contact ? `/account/companies/${r.engagementId}` : null,
        agreed: r.state === 'confirmed',
      }
    }))
  },
}
