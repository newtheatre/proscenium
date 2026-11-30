// The licensing export (BAR-44) for a range of operating days, as a CSV file. Audited as an export.
import { setResponseHeader } from 'h3'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { EXPORT_LIMIT, licensingCsv } from '../../../exports'

const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/) // not-policy: a YYYY-MM-DD date

export default defineRoute({
  ability: 'bar.report.export',
  rateLimit: 'export',
  input: z.object({ from: DAY, to: DAY }).strict().refine(v => v.from <= v.to, { message: 'The range ends before it starts.', path: ['to'] }),
}, async (event, { input, unit }) => {
  const { csv, rows } = await licensingCsv(input)
  unit.audit({ action: 'export', ability: 'bar.report.export', detail: { file: 'licensing', from: input.from, to: input.to, rows, limit: EXPORT_LIMIT } })
  setResponseHeader(event, 'content-type', 'text/csv; charset=utf-8')
  setResponseHeader(event, 'content-disposition', `attachment; filename="bar-licensing-${input.from}-to-${input.to}.csv"`)
  return csv
})
