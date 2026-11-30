// The range of operating days a bar report covers (S14): both ends or neither, and with neither,
// the first of this month to today. Shared by takings and stock reports.
import { z } from 'zod'
import { nowMs } from '#kit'
import { dayBounds, operatingDayOf } from '#modules/core'

const DAY = z.string().regex(/^\d{4}-\d{2}-\d{2}$/) // not-policy: a YYYY-MM-DD date

/** A route input with an optional range of days beside `shape`'s own fields. */
export function reportDaysInput<T extends z.ZodRawShape>(shape: T) {
  return z.object({ from: DAY.optional(), to: DAY.optional(), ...shape })
    .refine(v => !v.from === !v.to, { message: 'Give the first and last day, or neither.', path: ['to'] })
    .refine(v => !v.from || !v.to || v.from <= v.to, { message: 'The range ends before it starts.', path: ['to'] })
}

/** The days asked for, or this month so far, with the instants the first starts and the last ends. */
export async function reportDays(input: { from?: string, to?: string }): Promise<{ from: string, to: string, start: number, end: number }> {
  const today = await operatingDayOf(nowMs())
  const from = input.from ?? `${today.slice(0, 8)}01` // not-policy: the first of this month
  const to = input.to ?? today
  return { from, to, start: (await dayBounds(from)).start, end: (await dayBounds(to)).end }
}
