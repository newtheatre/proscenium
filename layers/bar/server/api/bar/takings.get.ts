// Bar takings by payment method for a range of operating days (BAR-42), as the money moved: each
// payment when it was taken, each refund when it went back. Beside them, the bar's income in the
// ledger for the same instants, VAT included, which they should equal. With no range, this month.
import { z } from 'zod'
import { defineRoute, nowMs, useSetting } from '#kit'
import { dayBounds, operatingDayOf } from '#modules/core'
import { moduleTakings } from '#modules/finance'
import { methodTakings } from '#modules/payments'

const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/) // not-policy: a YYYY-MM-DD date

export default defineRoute({
  ability: 'bar.report.view',
  rateLimit: 'default',
  input: z.object({ from: DAY.optional(), to: DAY.optional() })
    .refine(v => !v.from === !v.to, { message: 'Give the first and last day, or neither.', path: ['to'] })
    .refine(v => !v.from || !v.to || v.from <= v.to, { message: 'The range ends before it starts.', path: ['to'] }),
}, async (_event, { input }) => {
  const today = await operatingDayOf(nowMs())
  const from = input.from ?? `${today.slice(0, 8)}01` // not-policy: the first of this month
  const to = input.to ?? today
  const window = { from: (await dayBounds(from)).start, to: (await dayBounds(to)).end }
  const [methods, ledger] = await Promise.all([methodTakings('bar', null, window), moduleTakings('bar', window.from, window.to)])
  return { from, to, currency: await useSetting('core.locale.currency') as string, methods, ledger }
})
