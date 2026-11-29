// Erasure (part 2, T-AV-34): each Google or Microsoft consent is withdrawn after the stage commits;
// the registry deletes the connections and their blocks. A failed revoke never holds the erasure.
import { sql } from 'drizzle-orm'
import { inAccountScope, useDb, type UnitView } from '#kit'
import { revokeLater, type ConnectionRow } from '../../calendars'

export default {
  async erase(unit: UnitView, subject: { accountId?: string }) {
    if (!subject.accountId) return
    const rows = await useDb().all<Pick<ConnectionRow, 'id' | 'kind' | 'token'>>(sql`SELECT id, kind, token FROM availability_calendar_connections
      WHERE ${inAccountScope('account_id', subject.accountId)} AND kind <> 'ics'`)
    for (const row of rows) revokeLater(unit, row)
  },
}
