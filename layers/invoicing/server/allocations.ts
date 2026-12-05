// What an invoice, bill or credit note has allocated, and who is the same person, shared by every
// payment, give-back, credit and write-off, and by the second-person checks.
import { first, type UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'

type Refused = { code: string, reason: string, remedy?: string }

/** Raises an open document's allocated amount, closing it at its total; `guard` adds to the predicate after ?1 to ?3. */
export function raiseAllocated(unit: UnitView, documentId: string, raise: { amountMinor: number, at: number, guard: string, params?: unknown[] }, refused: Refused): void {
  unit.add({
    sql: `UPDATE invoicing_invoices SET allocated_minor = allocated_minor + ?1,
      state = CASE WHEN allocated_minor + ?1 = total_minor THEN 'closed' ELSE state END, updated_at = ?2
      WHERE id = ?3 AND state = 'open' AND ${raise.guard}`, // not-policy: numbered parameters
    params: [raise.amountMinor, raise.at, documentId, ...(raise.params ?? [])],
  }).expect(1, refused)
}

/** Whether an account stamped on a row is this person, counting accounts merged into either. */
export async function sameAccount(stamped: string | null, accountId: string | null | undefined): Promise<boolean> {
  if (!stamped || !accountId) return false
  return !!(await first(`SELECT 1 AS same WHERE ? IN (${accountScopeSql('?2')})`, stamped, accountId))
}
