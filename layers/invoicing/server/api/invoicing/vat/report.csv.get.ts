// S15's download: the same figures as a CSV.
import { setResponseHeader } from 'h3'
import { defineRoute, wordsFrom } from '#kit'
import { vatCsv, vatReport } from '../../../vat'
import { rangeFor, vatRange } from '../../../vat-input'
import catalogue from '../../../../i18n/en-GB/documents.json'

const say = wordsFrom(catalogue)

export default defineRoute({ ability: 'invoicing.invoice.view', rateLimit: 'export', input: vatRange }, async (event, { input, actor }) => {
  const { from, to } = await rangeFor(actor, input)
  const report = await vatReport(from, to)
  setResponseHeader(event, 'content-type', 'text/csv; charset=utf-8')
  setResponseHeader(event, 'content-disposition', `attachment; filename="vat-${from}-to-${to}.csv"`)
  return vatCsv(report, {
    headers: [say('invoicing.vat-csv.section'), say('invoicing.vat-csv.code'), say('invoicing.vat-csv.net'), say('invoicing.vat-csv.vat')],
    side: side => say(`invoicing.vat-csv.${side}`),
    other: say('invoicing.vat-csv.other'),
    output: say('invoicing.vat-csv.output'),
    input: say('invoicing.vat-csv.input'),
    due: say('invoicing.vat-csv.due'),
  })
})
