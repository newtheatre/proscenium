// G7 (CO-11): a private hirer's company follows the person. Core's erasure keeps per-row columns, so
// erasing the account anonymises its name, public name, address and invoice email here; settlements keep their figures.
import { nowMs } from '#kit'
import type { UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'

const ID_TAIL = 8 // not-policy: enough of the id to tell erased hirers apart
const ERASED_NAME = `'Private hirer ' || substr(id, -${ID_TAIL})`

export default {
  async erase(unit: UnitView, subject: { accountId?: string }) {
    if (!subject.accountId) return
    unit.add({
      sql: `UPDATE companies_companies SET name = ${ERASED_NAME}, name_key = '', public_name = NULL, legal_name = NULL,
          address = NULL, postcode = NULL, invoice_email = NULL, updated_at = ?2
        WHERE individual = 1 AND data_class = 'personal' AND name <> ${ERASED_NAME} AND individual_account_id IN (${accountScopeSql('?1')})`,
      params: [subject.accountId, nowMs()],
    })
  },
}
