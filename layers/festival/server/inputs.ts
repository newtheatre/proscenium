// Request bodies for the festival routes, bounded as the data model bounds the columns.
import { z } from 'zod'
import { idSchema, refuse } from '#kit'
import { LIMITS, OPENS } from '../shared/festival'
import { ENQUIRIES, ORDER_BY, SALE_STATES, TAKE_DOWNS, WORK_STATES } from '../shared/works'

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

// FE-10: a work's fields as the data model bounds them; a patch names only what changes.
const workFields = z.object({
  title: z.string().trim().min(1).max(LIMITS.workTitle),
  artistName: z.string().trim().min(1).max(LIMITS.workTitle),
  medium: text(LIMITS.workMedium),
  dimensions: text(LIMITS.workDimensions),
  year: z.number().int().min(LIMITS.yearFrom).max(LIMITS.yearTo).nullable(),
  description: text(LIMITS.workDescription),
  location: text(LIMITS.workLocation),
  sale: z.enum(SALE_STATES),
  price: z.number().int().min(0).nullable(),
  imageShown: z.boolean(),
  imageCredit: text(LIMITS.workMedium),
  artistAccountId: idSchema('acc').nullable(),
})
export const workInput = workFields.strict()
export const workPatch = workFields.partial().strict()
export const workMoveInput = z.object({ to: z.enum(WORK_STATES) }).strict()
export const worksOrderInput = z.object({ ids: z.array(idSchema('exw')).min(1).max(LIMITS.works) }).strict()
export const takeDownInput = z.object({ what: z.enum(TAKE_DOWNS) }).strict()
export const peopleInput = z.object({ q: z.string().trim().min(3).max(120) }).strict() // not-policy: the search index needs three letters
export const imageInput = z.object({ fileId: z.string().min(1).max(LIMITS.fileId) }).strict()
export const exhibitionInput = z.object({
  worksFrom: z.number().int().min(0).nullable(),
  showPrices: z.boolean(),
  enquiries: z.enum(ENQUIRIES),
  enquiriesEmail: z.email().max(LIMITS.email).nullable(),
  orderBy: z.enum(ORDER_BY),
}).strict()
