// Request bodies for the festival routes, bounded as the data model bounds the columns.
import { z } from 'zod'
import { idSchema, refuse } from '#kit'
import { LIMITS, OPENS } from '../shared/festival'

const text = (max: number) => z.string().trim().max(max).transform(v => v || null).nullable()

export const createInput = z.object({ seasonId: idSchema('sea') }).strict()

export const detailsInput = z.object({
  opens: z.enum(OPENS).optional(),
  opensAt: z.number().int().nonnegative().nullable().optional(),
  wordEvent: text(LIMITS.word).optional(),
  wordEvents: text(LIMITS.word).optional(),
  wordFestival: text(LIMITS.word).optional(),
  info: text(LIMITS.info).optional(),
  travelMinutes: z.number().int().min(0).max(LIMITS.travel).nullable().optional(),
}).strict()

const day = z.object({
  operatingDay: z.iso.date(),
  label: text(LIMITS.dayLabel),
  gridFrom: z.number().int().min(0).max(LIMITS.dayMinutes - 1).nullable(),
  gridUntil: z.number().int().min(1).max(LIMITS.gridUntil).nullable(),
  note: text(LIMITS.dayNote),
}).strict().refine(d => d.gridFrom === null || d.gridUntil === null || d.gridUntil > d.gridFrom, { message: 'The grid must end after it starts.', path: ['gridUntil'] })

export const daysInput = z.object({ days: z.array(day).max(LIMITS.days) }).strict()

const column = z.object({
  spaceId: idSchema('spc'),
  shortLabel: text(LIMITS.shortLabel),
  colour: z.string().regex(/^#[0-9a-f]{6}$/).nullable(), // not-policy: a colour's hex digits
  shown: z.boolean(),
}).strict()

export const columnsInput = z.object({ columns: z.array(column).max(LIMITS.columns) }).strict()

export const emptyInput = z.object({}).strict()

const NOT_FOUND = () => refuse('core.not-found', 'There is nothing here.', { status: 404 })
const param = (prefix: string) => (value: string | undefined): string => {
  const parsed = idSchema(prefix).safeParse(value)
  return parsed.success ? parsed.data : NOT_FOUND()
}
export const festivalParam = param('fvl')
export const performanceParam = param('perf')

// The setting's ceiling, so a device plan is never longer than any plan may be (PL-4).
export const keepDeviceInput = z.object({ performanceIds: z.array(idSchema('perf')).max(LIMITS.planMax) }).strict()

export const noteInput = z.object({ body: z.string().trim().min(1).max(LIMITS.noteBody) }).strict()
