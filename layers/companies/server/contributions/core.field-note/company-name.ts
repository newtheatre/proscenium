// G3 (CO-12): a production linked to a company through a live engagement takes the company's public
// name, so the company name field says a rename of the company will overwrite an edit made here.
import { first } from '#kit'

export default {
  record: 'core.production',
  field: 'companyName',
  async note(productionId: string) {
    const linked = await first<{ company: string }>(`SELECT coalesce(c.public_name, c.name) AS company FROM companies_engagements e JOIN companies_companies c ON c.id = e.company_id
      WHERE e.production_id = ? AND e.state NOT IN ('cancelled', 'settled') LIMIT 1`, productionId)
    return linked ? { key: 'companies.production.name-follows', params: { company: linked.company } } : null
  },
}
