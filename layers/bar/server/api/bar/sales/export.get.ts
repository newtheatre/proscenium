// The bar sales list as a CSV file (BAR-40): the filters on screen, up to EXPORT_LIMIT rows. Audited as an export.
import { setResponseHeader } from 'h3'
import { defineRoute } from '#kit'
import { EXPORT_LIMIT, salesCsv } from '../../../exports'
import { salesFilters } from '../../../refunds'

export default defineRoute({ ability: 'bar.report.export', rateLimit: 'export', input: salesFilters }, async (event, { input, unit }) => {
  const { csv, rows } = await salesCsv(input)
  unit.audit({ action: 'export', ability: 'bar.report.export', detail: { file: 'sales', rows, limit: EXPORT_LIMIT } })
  setResponseHeader(event, 'content-type', 'text/csv; charset=utf-8')
  setResponseHeader(event, 'content-disposition', 'attachment; filename="bar-sales.csv"')
  return csv
})
