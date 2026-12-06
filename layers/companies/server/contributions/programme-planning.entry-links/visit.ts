// PP-43, CO-53: an accepted entry links to the engagement it opened (CO-13), for a live contact of its company.
import { all } from '#kit'
import { accountScopeSql } from '#kit/accounts'

const PREFIX = 'programme-planning:entry:'

export default {
  async linksFor(entryIds: string[], accountId: string) {
    const rows = await all<{ id: string, sourceRef: string }>(`SELECT g.id, g.source_ref AS sourceRef FROM companies_engagements g
      WHERE g.source_ref IN (SELECT ?1 || value FROM json_each(?2)) AND g.state <> 'cancelled'
        AND EXISTS (SELECT 1 FROM companies_contacts k WHERE k.company_id = g.company_id AND k.ended_at IS NULL AND k.account_id IN (${accountScopeSql('?3')}))`,
    PREFIX, JSON.stringify(entryIds), accountId)
    return rows.map(r => ({ entryId: r.sourceRef.slice(PREFIX.length), to: `/account/companies/${encodeURIComponent(r.id)}`, labelKey: 'companies.entry-links.visit' }))
  },
}
