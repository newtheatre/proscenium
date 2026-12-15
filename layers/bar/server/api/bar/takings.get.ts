// Bar takings by payment method for a range of operating days (BAR-42), as the money moved: each
// payment when it was taken, each refund when it went back. Beside them, the bar's income in the
// ledger for the same instants, VAT included, which they should equal. With no range, this month.
import { z } from 'zod'
import { defineRoute, useSetting } from '#kit'
import { moduleTakings } from '#modules/finance'
import { methodTakings } from '#modules/payments'
import { checkReportDays, REPORT_DAYS, reportDays } from '../../report-days'

export default defineRoute({
  ability: 'bar.report.view',
  rateLimit: 'default',
  input: z.object(REPORT_DAYS).superRefine(checkReportDays),
}, async (_event, { input }) => {
  const { from, to, start, end } = await reportDays(input)
  const [methods, ledger] = await Promise.all([methodTakings('bar', null, { from: start, to: end }), moduleTakings('bar', start, end)])
  return { from, to, currency: await useSetting('core.locale.currency') as string, methods, ledger }
})
