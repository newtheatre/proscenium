// To core.person-busy (rule F3): each person called to a published call, over their own time, firm.
import { sql } from 'drizzle-orm'
import { useDb } from '#kit'
import type { PersonBusy } from '#modules/core'

export default {
  async busy({ accountIds, from, to }) {
    const asked = sql`p.account_id IN (SELECT value FROM json_each(${JSON.stringify(accountIds)}))` // exact-account: the contract answers only for the ids asked
    const rows = await useDb().all<{ account_id: string, call_id: string, from_at: number, until_at: number }>(sql`SELECT p.account_id, p.call_id,
        coalesce(p.from_at, c.starts_at) AS from_at, coalesce(p.until_at, c.ends_at) AS until_at
      FROM rehearsals_call_people p JOIN rehearsals_calls c ON c.id = p.call_id
      WHERE c.state = 'published' AND ${asked} AND coalesce(p.from_at, c.starts_at) < ${to} AND coalesce(p.until_at, c.ends_at) > ${from}
      ORDER BY p.account_id, from_at, p.call_id`)
    return rows.map(r => ({ accountId: r.account_id, kind: 'rehearsal', from: r.from_at, to: r.until_at, firm: true, labelKey: 'rehearsals.person-busy.call', record: { type: 'rehearsals.call', id: r.call_id } }))
  },
} satisfies PersonBusy
