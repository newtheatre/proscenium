// R5: retention erases, never deletes. A finished loan past inventory.loans.keep-for loses the
// borrower's details and its free text, a closed fault past inventory.faults.keep-for its words and
// photos, so an item's history keeps every row it points at. Each statement is set-wise and safe to run again.
import { sql } from 'drizzle-orm'
import { nowMs, useSetting, type UnitView } from '#kit'
import { ERASED } from '#kit/db'
import { detachFile } from '#modules/core'
import { photosPast } from './fault-reading'

const SECOND = 1000 // not-policy: settings are whole seconds
const erased = (column: string, marker: string) => sql.raw(`${column} = CASE WHEN ${column} IS NULL THEN NULL ELSE '${marker}' END`)
const live = (column: string, marker: string) => sql.raw(`(${column} IS NOT NULL AND ${column} <> '${marker}')`)

export async function sweepRetention(unit: UnitView): Promise<void> {
  const at = nowMs()
  const loansBefore = at - (await useSetting('inventory.loans.keep-for') as number) * SECOND
  const { anonymise: person, redact: words } = ERASED
  unit.add(sql`UPDATE inventory_loans SET ${erased('borrower_name', person)}, ${erased('borrower_email', person)}, borrower_phone = NULL,
      ${erased('purpose', words)}, ${erased('decline_note', words)}, more_time_on = NULL
    WHERE state IN ('returned', 'declined', 'cancelled') AND coalesce(returned_at, decided_at, updated_at) < ${loansBefore}
      AND (${live('borrower_name', person)} OR ${live('borrower_email', person)} OR borrower_phone IS NOT NULL OR ${live('purpose', words)} OR ${live('decline_note', words)})`)
  const faultsBefore = at - (await useSetting('inventory.faults.keep-for') as number) * SECOND
  unit.add(sql`UPDATE inventory_faults SET ${erased('description', words)}, ${erased('resolution', words)}
    WHERE state IN ('repaired', 'written-off') AND closed_at < ${faultsBefore} AND (${live('description', words)} OR ${live('resolution', words)})`)
  // Photos go with the words; core's files are only removed through core (tens of faults a year).
  for (const photo of await photosPast(faultsBefore)) await detachFile(unit, photo)
}
