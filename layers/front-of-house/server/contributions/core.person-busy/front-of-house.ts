// FH-52: Front of house's busy time for core.person-busy. A live place on a shift, call to end; firm
// once confirmed, a request is not. Shadows count: they are there all the same. Merged accounts count.
import { sql } from 'drizzle-orm'
import { inAccountScope, useDb } from '#kit'
import type { PersonBusy } from '#modules/core'

export default {
  async busy({ accountIds, from, to }) {
    const rows = await useDb().all<{ account_id: string, shift_id: string, call_at: number, ends_at: number, state: string }>(sql`
      SELECT DISTINCT a.value AS account_id, s.id AS shift_id, s.call_at, s.ends_at, x.state
      FROM json_each(${JSON.stringify(accountIds)}) a
      JOIN front_of_house_assignments x ON ${inAccountScope('x.account_id', sql`a.value`)}
      JOIN front_of_house_shifts s ON s.id = x.shift_id
      WHERE x.state IN ('requested', 'confirmed', 'release_requested', 'checked_in') AND s.state IN ('draft', 'published')
        AND s.call_at < ${to} AND s.ends_at > ${from}
      ORDER BY a.value, s.call_at`)
    return rows.map(r => ({
      accountId: r.account_id,
      kind: 'shift',
      from: r.call_at,
      to: r.ends_at,
      firm: r.state !== 'requested',
      labelKey: 'front-of-house.person-busy.shift',
      record: { type: 'front-of-house.shift', id: r.shift_id },
    }))
  },
} satisfies PersonBusy
