// PD-26: each performance's licensed figure and royalty for Reports, from the sent return where there
// is one and the live figures until then, so the licensing return lists what the holder will be sent.
import { sql } from 'drizzle-orm'
import { useDb, type Breakdown, type MeasureQuery, type MeasureRow } from '#kit'
import { keyColumn, measuredPerformances } from '#modules/core'
import { returnLines } from './licence-return'
import { licencesOf } from './licences'

type Column = 'figure' | 'royalty'
interface Line { performanceId: string, productionId: string, currency: string, value: number }
const SUPPORTED: Breakdown[] = ['performance', 'production']

/** One production's return lines with a value in the column, from every licence that bears one. */
async function linesOf(productionId: string, column: Column): Promise<Line[]> {
  const out: Line[] = []
  for (const licence of await licencesOf(productionId)) {
    if (column === 'figure' && !licence.royaltyMeasure) continue
    for (const line of await returnLines(licence)) {
      const value = line[column]
      if (value !== null) out.push({ performanceId: line.performanceId, productionId, currency: licence.currency, value })
    }
  }
  return out
}

/** Sums one column of the return lines over the performances in the period and scope. */
export async function sumReturnLines(query: MeasureQuery, column: Column): Promise<{ rows: MeasureRow[] } | 'unsupported'> {
  if (query.by.some(k => !SUPPORTED.includes(k))) return 'unsupported'
  const performances = measuredPerformances(query, ['production'])
  if (!performances) return 'unsupported'
  const inPeriod = await useDb().all<{ id: string, productionId: string }>(sql`SELECT mp.performance_id AS id, mp.${sql.raw(keyColumn('production'))} AS productionId FROM (${performances}) mp`)
  const wanted = new Set(inPeriod.map(p => p.id))
  const sums = new Map<string, MeasureRow>()
  for (const productionId of new Set(inPeriod.map(p => p.productionId))) {
    for (const line of (await linesOf(productionId, column)).filter(l => wanted.has(l.performanceId))) {
      const keys = Object.fromEntries(query.by.map(k => [k, k === 'performance' ? line.performanceId : productionId]))
      const at = `${JSON.stringify(keys)} ${line.currency}`
      const row = sums.get(at) ?? { keys, value: 0, currency: line.currency }
      row.value += line.value
      sums.set(at, row)
    }
  }
  return { rows: [...sums.values()] }
}
