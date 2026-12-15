// P2: an entry's people are held by its pencils, advisory and never firm, while it is still a candidate.
import { sql } from 'drizzle-orm'
import { inAccountScope, useDb } from '#kit'
import type { PersonBusy } from '#modules/core'
import { inUse } from '../../people'

export default {
  async busy({ accountIds, from, to }) {
    const rows = await useDb().all<{ account_id: string, id: string, starts_at: number, ends_at: number }>(sql`
      SELECT DISTINCT a.value AS account_id, c.id, c.starts_at, c.ends_at
      FROM json_each(${JSON.stringify(accountIds)}) a
      JOIN programme_planning_entry_people ep ON ${inAccountScope('ep.account_id', sql`a.value`)} AND ${sql.raw(inUse('ep'))}
      JOIN programme_planning_entries e ON e.id = ep.entry_id AND e.state = 'candidate'
      JOIN programme_planning_pencils c ON c.entry_id = e.id
      WHERE c.starts_at < ${to} AND c.ends_at > ${from}
      ORDER BY a.value, c.starts_at, c.id`)
    return rows.map(r => ({
      accountId: r.account_id,
      kind: 'pencil',
      from: r.starts_at,
      to: r.ends_at,
      firm: false,
      labelKey: 'programme-planning.person-busy.pencil',
      record: { type: 'programme-planning.pencil', id: r.id },
    }))
  },
} satisfies PersonBusy
