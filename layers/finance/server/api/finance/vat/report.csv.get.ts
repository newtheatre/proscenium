// FIN-07's download: the same figures as a CSV, for the VAT return.

import { z } from 'zod'
import { defineRoute, wordsFrom } from '#kit'
import { VAT_CSV_WORDS, vatCsv, vatReport, type VatCsvWords } from '../../../vat'
import catalogue from '../../../../i18n/en-GB.json'

const say = wordsFrom(catalogue)

export default defineRoute({ ability: 'finance.ledger.export', rateLimit: 'export', input: z.object({ from: z.iso.date(), to: z.iso.date() }).strict() }, async (event, { input }) => {
  const report = await vatReport(input.from, input.to)
  event.res.headers.set('content-type', 'text/csv; charset=utf-8')
  event.res.headers.set('content-disposition', `attachment; filename="vat-${input.from}-to-${input.to}.csv"`)
  return vatCsv(report, Object.fromEntries(VAT_CSV_WORDS.map(k => [k, say(`finance.vat-csv.${k}`)])) as VatCsvWords)
})
