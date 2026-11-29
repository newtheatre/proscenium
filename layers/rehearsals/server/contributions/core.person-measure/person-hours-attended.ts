// I-24 (R3-27): each person's minutes at calls they were marked present or late at, their own times
// where they have them; nothing while attendance is off. Only Reports reads it, audited (RH-51).
import { sql } from 'drizzle-orm'
import { definePersonMeasure, useDb, useSetting, type PersonMeasureQuery } from '#kit'
import { boundsOf } from '../../sheets'

const MINUTE = 60_000 // not-policy: milliseconds in a minute

async function read(query: PersonMeasureQuery) {
  if (query.scope && !('production' in query.scope)) return 'unsupported' as const
  if (!await useSetting('rehearsals.attendance.enabled')) return { rows: [] }
  const { from, to } = await boundsOf({ coversFrom: query.from, coversTo: query.to })
  const production = query.scope && 'production' in query.scope ? sql` AND c.production_id = ${query.scope.production}` : sql``
  const rows = await useDb().all<{ person: string, production_id: string, ms: number }>(sql`SELECT p.account_id AS person, c.production_id,
      sum(coalesce(p.until_at, c.ends_at) - coalesce(p.from_at, c.starts_at)) AS ms
    FROM rehearsals_call_people p JOIN rehearsals_calls c ON c.id = p.call_id
    WHERE p.attendance IN ('present', 'late') AND c.state IN ('published', 'done') AND c.starts_at >= ${from} AND c.starts_at < ${to}${production}
    GROUP BY p.account_id${query.by === 'production' ? sql`, c.production_id` : sql``}`)
  return { rows: rows.map(r => ({ person: r.person, value: Math.round(r.ms / MINUTE), ...(query.by === 'production' ? { keys: { production: r.production_id } } : {}) })) }
}

export default definePersonMeasure({
  label: 'rehearsals.measures.person-hours-attended',
  unit: 'minutes',
  combine: 'sum',
  by: ['production'],
  ability: 'rehearsals.person-hours.read',
  purpose: 'rehearsals.calls',
  side: 'members',
  read,
})
