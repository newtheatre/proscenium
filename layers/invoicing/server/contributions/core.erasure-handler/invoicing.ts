// Erasure (spec 05): a person's draft invoices go, with their lines and files. Issued invoices are the
// theatre's financial record; their columns' own rules say what happens to them.
import { nowMs, type UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'

const DRAFTS = `SELECT id FROM invoicing_invoices WHERE state = 'draft' AND party_account_id IN (${accountScopeSql('?1')})`

export default {
  async erase(unit: UnitView, subject: { accountId?: string }) {
    if (!subject.accountId) return
    unit.add({
      sql: `UPDATE core_files SET state = 'deleted', deleted_at = ?2, purge_after = ?2 WHERE owner_type = 'invoicing.invoice' AND owner_id IN (${DRAFTS}) AND state IN ('pending', 'ready', 'rejected')`,
      params: [subject.accountId, nowMs()],
    })
    unit.add({ sql: `DELETE FROM invoicing_lines WHERE invoice_id IN (${DRAFTS})`, params: [subject.accountId] })
    unit.add({ sql: `DELETE FROM invoicing_invoices WHERE id IN (${DRAFTS})`, params: [subject.accountId] })
  },
}
