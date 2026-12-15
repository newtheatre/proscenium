// What a programme import reads (C-63): a spreadsheet's rows or a pretalx schedule's sessions, as
// items with local times placed in the theatre's time zone (IM4). Nothing here reads the database.
import { instantOfLocal, localParts } from '#kit/clock'

export type ItemRefusal = 'no-title' | 'bad-date' | 'bad-time' | 'no-such-time' | 'ends-first' | 'title-too-long' | 'no-room' | 'repeated' | 'room-unmapped'

/** One date of one production, as the source gives it. */
export interface ImportItem {
  line: number
  /** The production's id in the source; rows sharing one make one production. */
  productionRef: string
  performanceRef: string
  title: string
  summary: string | null
  description: string | null
  room: string
  startsAt: number
  endsAt: number
  category: string | null
  track: string | null
  people: string[]
}

/** `unscheduled` counts pretalx sessions with no date yet, which are left out rather than refused (R1). */
export interface ReadSource { items: ImportItem[], refused: { line: number, reason: ItemRefusal }[], unscheduled: number }

const TITLE_MAX = 200 // not-policy: core_productions' bound on a title
const SUMMARY_MAX = 300 // not-policy: core_productions' bound on a summary
const DESCRIPTION_MAX = 5000 // not-policy: a production's description, as the console's field takes it
const REF_MAX = 200 // not-policy: the data model's bound on external_ref
const MINUTE = 60_000 // not-policy: milliseconds in a minute
const HOUR = 60 // not-policy: minutes in an hour

/** The headings a spreadsheet may use for each field, matched without case (the documented columns). */
export const COLUMNS = {
  title: ['title', 'name', 'show', 'event', 'session'],
  date: ['date', 'day'],
  starts: ['starts', 'start', 'start time', 'time', 'from'],
  ends: ['ends', 'end', 'end time', 'until', 'to'],
  duration: ['duration', 'duration minutes', 'minutes', 'length', 'running time'],
  room: ['room', 'space', 'location', 'venue'],
  category: ['category', 'type'],
  track: ['track', 'strand', 'collection'],
  summary: ['summary'],
  description: ['description', 'about'],
  reference: ['reference', 'ref', 'id'],
  people: ['people', 'speakers', 'performers'],
} as const
type Field = keyof typeof COLUMNS

/** A local date and time to an instant, or why not: a time in the spring gap does not exist (IM4). */
export function placeLocal(date: string, time: string, zone: string): number | 'no-such-time' {
  const at = instantOfLocal(date, time, zone)
  const p = localParts(at, zone)
  const shown = `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}T${String(p.hour).padStart(2, '0')}:${String(p.minute).padStart(2, '0')}`
  return shown === `${date}T${time}` ? at : 'no-such-time'
}

const EXCEL_EPOCH = Date.UTC(1899, 11, 30) // not-policy: day 0 of a spreadsheet's day count
const DAY = 86_400_000 // not-policy: milliseconds in a day

/** YYYY-MM-DD from 2026-03-14, 14/03/2026 (day first, as in Britain) or a spreadsheet's day count. */
export function readDate(text: string): string | null {
  const t = text.trim()
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ].*)?$/.exec(t) // not-policy: a date's or time's digits
  if (m) return validDate(+m[1]!, +m[2]!, +m[3]!) // not-policy: a date's or time's digits
  m = /^(\d{1,2})[/.](\d{1,2})[/.](\d{4})$/.exec(t) // not-policy: a date's or time's digits
  if (m) return validDate(+m[3]!, +m[2]!, +m[1]!) // not-policy: a date's or time's digits
  if (/^\d{5}(\.\d+)?$/.test(t)) return new Date(EXCEL_EPOCH + Math.floor(Number(t)) * DAY).toISOString().slice(0, 10) // not-policy: YYYY-MM-DD
  return null
}

function validDate(y: number, mo: number, d: number): string | null {
  const at = new Date(Date.UTC(y, mo - 1, d))
  return at.getUTCFullYear() === y && at.getUTCMonth() === mo - 1 && at.getUTCDate() === d ? at.toISOString().slice(0, 10) : null // not-policy: YYYY-MM-DD
}

/** HH:mm from 19:30, 7:30pm, 19.30, or a spreadsheet's fraction of a day. */
export function readTime(text: string): string | null {
  const t = text.trim().toLowerCase()
  const m = /^(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?\s*(am|pm)?$/.exec(t)
  if (m && (m[2] !== undefined || m[3])) { // not-policy: a date's or time's digits
    let h = Number(m[1])
    const mi = Number(m[2] ?? 0)
    if (m[3] === 'pm' && h < 12) h += 12 // not-policy: the afternoon on a twelve-hour clock
    if (m[3] === 'am' && h === 12) h = 0 // not-policy: midnight on a twelve-hour clock
    return h < 24 && mi < HOUR ? `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}` : null // not-policy: a day's hours
  }
  if (/^0?\.\d+$/.test(t)) {
    const minutes = Math.round(Number(t) * 24 * HOUR) // not-policy: a day's minutes
    return `${String(Math.floor(minutes / HOUR)).padStart(2, '0')}:${String(minutes % HOUR).padStart(2, '0')}`
  }
  return null
}

const clip = (text: string | undefined, max: number) => (text ?? '').trim().slice(0, max) || null
const names = (text: string | undefined) => (text ?? '').split(/[,;]/).map(n => n.trim()).filter(Boolean)
const keyOf = (text: string) => text.trim().toLowerCase().replace(/[\s_]+/g, ' ')

function headings(row: string[]): Partial<Record<Field, number>> {
  const found: Partial<Record<Field, number>> = {}
  row.forEach((cell, i) => {
    const heading = keyOf(cell)
    const field = (Object.keys(COLUMNS) as Field[]).find(f => (COLUMNS[f] as readonly string[]).includes(heading))
    if (field && found[field] === undefined) found[field] = i
  })
  return found
}

/** A length as minutes (90) or hours and minutes (1:30), as a festival's own sheet writes it. */
function readMinutes(text: string): number | null {
  const m = /^(?:(\d{1,2}):)?(\d{1,4})$/.exec(text.trim()) // not-policy: a duration's digits
  const minutes = m ? Number(m[1] ?? 0) * HOUR + Number(m[2]) : 0
  return minutes > 0 ? minutes : null
}

/** An end time on the start's day, or the next day when it is earlier than the start. */
function endOf(date: string, starts: string, ends: string, zone: string): number | 'no-such-time' {
  const endDate = ends <= starts ? new Date(Date.parse(date) + DAY).toISOString().slice(0, 10) : date // not-policy: YYYY-MM-DD
  return placeLocal(endDate, ends, zone)
}

interface SheetContext { zone: string, importId: string, at: Partial<Record<Field, number>> }

function sheetItem(row: string[], line: number, ctx: SheetContext): ImportItem | ItemRefusal {
  const cell = (f: Field) => (ctx.at[f] === undefined ? '' : row[ctx.at[f]!] ?? '').trim()
  const title = cell('title')
  if (!title) return 'no-title'
  if (title.length > TITLE_MAX) return 'title-too-long'
  const date = readDate(cell('date'))
  if (!date) return 'bad-date'
  const starts = readTime(cell('starts'))
  const ends = readTime(cell('ends'))
  const minutes = ends ? null : readMinutes(cell('duration'))
  if (!starts || (!ends && !minutes)) return 'bad-time'
  const startsAt = placeLocal(date, starts, ctx.zone)
  const endsAt = ends ? endOf(date, starts, ends, ctx.zone) : typeof startsAt === 'number' ? startsAt + minutes! * MINUTE : startsAt
  if (startsAt === 'no-such-time' || endsAt === 'no-such-time') return 'no-such-time'
  if (endsAt <= startsAt) return 'ends-first'
  const room = cell('room')
  if (!room) return 'no-room'
  const reference = cell('reference').slice(0, REF_MAX - 30) // not-policy: room for the prefix and the time
  const productionRef = reference ? `sheet:${reference}` : `import:${ctx.importId}:${keyOf(title)}`.slice(0, REF_MAX)
  return {
    line, productionRef, performanceRef: `${productionRef}@${date}T${starts}`.slice(0, REF_MAX), title,
    summary: clip(cell('summary'), SUMMARY_MAX), description: clip(cell('description'), DESCRIPTION_MAX),
    room, startsAt, endsAt, category: clip(cell('category'), TITLE_MAX), track: clip(cell('track'), TITLE_MAX), people: names(cell('people')),
  }
}

/**
 * A spreadsheet's rows. The first row names the columns (COLUMNS); each other row is one date.
 * Rows with the same reference, or with no reference and the same title, are one production.
 */
export function readSheet(rows: string[][], zone: string, importId: string): ReadSource {
  const at = headings(rows[0] ?? [])
  const items: ImportItem[] = []
  const refused: ReadSource['refused'] = []
  const seen = new Set<string>()
  rows.slice(1).forEach((row, i) => {
    const line = i + 2 // the heading is line 1
    const item = sheetItem(row, line, { zone, importId, at })
    if (typeof item === 'string') return void refused.push({ line, reason: item })
    if (seen.has(item.performanceRef)) return void refused.push({ line, reason: 'repeated' })
    seen.add(item.performanceRef)
    items.push(item)
  })
  return { items, refused, unscheduled: 0 }
}

interface PretalxSession {
  code?: string
  guid?: string
  title?: string
  date?: string | null
  duration?: string
  room?: string
  type?: string
  track?: string | null
  abstract?: string | null
  description?: string | null
  persons?: { public_name?: string, name?: string }[]
}

function minutesOf(duration: string | undefined): number | null {
  const m = /^(\d{1,3}):(\d{2})(?::00)?$/.exec(duration ?? '') // not-policy: a date's or time's digits
  return m ? Number(m[1]) * HOUR + Number(m[2]) : null
}

/** Why a session cannot be read, before its fields are taken. */
function sessionRefusal(s: PretalxSession, title: string): ItemRefusal | null {
  if (!title) return 'no-title'
  if (title.length > TITLE_MAX) return 'title-too-long'
  // pretalx writes each start with its offset, so it is one instant whatever the theatre's zone.
  if (Number.isNaN(Date.parse(s.date ?? '')) || !/[+-]\d{2}:\d{2}$|Z$/.test(s.date ?? '')) return 'bad-date'
  if (!minutesOf(s.duration)) return 'bad-time'
  return s.room?.trim() ? null : 'no-room'
}

function sessionItem(s: PretalxSession, line: number, event: string): ImportItem | ItemRefusal {
  const title = (s.title ?? '').trim()
  const refusal = sessionRefusal(s, title)
  if (refusal) return refusal
  const startsAt = Date.parse(s.date!)
  const minutes = minutesOf(s.duration)!
  const ref = `pretalx:${event}:${s.code ?? s.guid ?? line}`.slice(0, REF_MAX)
  return {
    line, productionRef: ref, performanceRef: ref, title,
    summary: clip(s.abstract ?? undefined, SUMMARY_MAX), description: clip(s.description ?? undefined, DESCRIPTION_MAX),
    room: s.room!.trim(), startsAt, endsAt: startsAt + minutes * MINUTE, category: clip(s.type?.trim() || s.track?.trim() || undefined, TITLE_MAX), track: clip(s.track ?? undefined, TITLE_MAX),
    people: (s.persons ?? []).map(p => (p.public_name ?? p.name ?? '').trim()).filter(Boolean),
  }
}

/** A pretalx schedule export (schedule.json): each session one production with one date. Only its public fields are read. */
export function readPretalx(json: unknown): ReadSource & { event: string } {
  const conference = (json as { schedule?: { conference?: { acronym?: string, days?: { rooms?: Record<string, PretalxSession[]> }[] } } })?.schedule?.conference
  if (!conference || !Array.isArray(conference.days)) throw new Error('not-a-schedule')
  const event = (conference.acronym ?? 'event').replace(/[^\w-]/g, '').slice(0, 60) || 'event' // not-policy: an event's short name in a reference
  const sessions = conference.days.flatMap(d => Object.values(d.rooms ?? {}).flat())
  const items: ImportItem[] = []
  const refused: ReadSource['refused'] = []
  const seen = new Set<string>()
  let unscheduled = 0
  sessions.forEach((s, i) => {
    const line = i + 1
    if ((s.date ?? '') === '') return void unscheduled++
    const item = sessionItem(s, line, event)
    if (typeof item === 'string') return void refused.push({ line, reason: item })
    if (seen.has(item.performanceRef)) return void refused.push({ line, reason: 'repeated' })
    seen.add(item.performanceRef)
    items.push(item)
  })
  return { event, items, refused, unscheduled }
}
