// Companies' answer to budgets.award-company (BC-39): a funding award's company contacts are its live contacts.
import { all } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { liveContacts } from '../../contacts'

export default {
  async companiesOf(accountId: string) {
    return (await all<{ id: string }>(`SELECT DISTINCT k.company_id AS id FROM companies_contacts k JOIN companies_companies c ON c.id = k.company_id
      WHERE k.ended_at IS NULL AND c.archived_at IS NULL AND k.account_id IN (${accountScopeSql('?1')})`, accountId)).map(r => r.id)
  },
  contacts: liveContacts,
}
