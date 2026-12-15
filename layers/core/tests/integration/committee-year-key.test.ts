// The committee-year key in a query gives what committeeYearKey gives, so a module can group its rows
// by committee year in SQL and line up with figures that work it out in code.
import { describe, expect, it } from 'vitest'
import { sql } from 'drizzle-orm'
import { committeeYearKey, committeeYearKeySql, useDb } from '#kit'
import { inContext } from '../../../../tests/integration/helpers'

const DAYS = ['2026-07-31', '2026-08-01', '2026-11-30', '2027-01-01', '2026-12-31']

describe('the committee-year key in SQL', () => {
  it.each(['07-31', '12-31'])('matches the key worked out in code for a year ending %s', async (yearEnd) => {
    const rows = await inContext(() => useDb().all<{ day: string, k: string }>(sql`SELECT d.value AS day, ${committeeYearKeySql(sql`d.value`, yearEnd)} AS k
      FROM json_each(${JSON.stringify(DAYS)}) d`))
    expect(rows.map(r => [r.day, r.k])).toEqual(DAYS.map(day => [day, committeeYearKey(day, yearEnd)]))
  })
})
