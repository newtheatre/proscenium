// Retention of issued invoices and bills (part 2, Erasure): the party's name, address and email are kept
// until invoicing.records.keep-for has run from the end of the finance year of issue, then anonymised.
import { localDate, nowMs, retentionSeconds, useSetting, type UnitView } from '#kit'
import { ERASED } from '#kit/db'
import { financeYearOf } from '#modules/finance'
import { invoices } from './db/schema'

const SECOND = 1000 // not-policy: milliseconds in a second

/** Which days of issue are past keep-for: every finance year that ended on or before the cut. */
async function sweptIssueDays(): Promise<{ sql: string, day: string } | null> {
  const keep = await retentionSeconds(invoices)
  if (keep === null || !await useSetting('core.locale.time-zone')) return null
  const cut = await localDate(nowMs() - keep * SECOND)
  const year = await financeYearOf(cut)
  return year.endsOn === cut ? { sql: 'issue_on <= ?2', day: cut } : { sql: 'issue_on < ?2', day: year.startsOn }
}

/** Anonymises the party on records out of draft issued on those days, and drops their PDFs. */
export async function sweepRecords(unit: UnitView): Promise<void> {
  const swept = await sweptIssueDays()
  if (!swept) return
  const at = nowMs()
  const due = `SELECT id FROM invoicing_invoices WHERE state <> 'draft' AND ${swept.sql}
    AND (bill_to_name <> '${ERASED.anonymise}' OR bill_to_address <> '' OR bill_to_email IS NOT NULL)`
  unit.add({
    sql: `UPDATE core_files SET state = 'deleted', deleted_at = ?1, purge_after = ?1 WHERE state IN ('pending', 'ready', 'rejected')
      AND id IN (SELECT pdf_file_id FROM invoicing_invoices WHERE pdf_file_id IS NOT NULL AND id IN (${due}))`,
    params: [at, swept.day],
  })
  unit.add({
    sql: `UPDATE invoicing_invoices SET bill_to_name = '${ERASED.anonymise}', bill_to_address = '', bill_to_email = NULL, pdf_file_id = NULL, updated_at = ?1
      WHERE id IN (${due})`,
    params: [at, swept.day],
  })
}
