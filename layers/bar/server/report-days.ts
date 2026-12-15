// The range of operating days a bar report covers (S14): both ends or neither, and with neither,
// the first of this month to today. Shared by takings and stock reports.
import { z } from 'zod'
import { nowMs } from '#kit'
import { dayBounds, operatingDayOf } from '#modules/core'

const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/) // not-policy: a YYYY-MM-DD date

/** The optional range of days, to spread into a route's input object. */
export const REPORT_DAYS = { from: DAY.optional(), to: DAY.optional() }

/** Refuses one end without the other, and a range that ends before it starts. */
export function checkReportDays(v: { from?: string, to?: string }, ctx: z.RefinementCtx): void {
  if (!v.from !== !v.to) ctx.addIssue({ code: 'custom', message: 'Give the first and last day, or neither.', path: ['to'] })
  else if (v.from && v.to && v.from > v.to) ctx.addIssue({ code: 'custom', message: 'The range ends before it starts.', path: ['to'] })
}

/** The days asked for, or this month so far, with the instants the first starts and the last ends. */
export async function reportDays(input: { from?: string, to?: string }): Promise<{ from: string, to: string, start: number, end: number }> {
  const today = await operatingDayOf(nowMs())
  const from = input.from ?? `${today.slice(0, 8)}01` // not-policy: the first of this month
  const to = input.to ?? today
  return { from, to, start: (await dayBounds(from)).start, end: (await dayBounds(to)).end }
}
