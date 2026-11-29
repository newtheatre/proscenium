// Reading a Google or Microsoft calendar (AV-31, I3): busy stretches only. Google's free/busy answer
// has nothing else in it; Microsoft's events are asked for their times and status only, never a subject.
import { instantOfLocal } from '#kit/clock'
import type { ImportedLevel, TentativeAs } from '../../../shared/levels'
import type { ReadBlock } from '../../ics'

const READ_SECONDS = 15 // not-policy: the outside call's timeout (part 4), as a calendar address
const GOOGLE_SPAN_MS = 60 * 86_400_000 // not-policy: one free/busy question covers at most sixty days; P-AV-1 confirms Google's limit
const MICROSOFT_PAGE = 250 // not-policy: events per page asked of Graph
const MICROSOFT_PAGES_MAX = 20 // not-policy: a guard against an unbounded calendar, five thousand events
const GOOGLE_FREEBUSY = 'https://www.googleapis.com/calendar/v3/freeBusy'
const GRAPH_VIEW = 'https://graph.microsoft.com/v1.0/me/calendarView'

export interface ProviderRead { accessToken: string, from: number, to: number, zone: string, tentativeAs: TentativeAs }

async function asked<T>(url: string, init: RequestInit): Promise<T> {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(READ_SECONDS * 1000) }) // not-policy: seconds to milliseconds
  if (!response.ok) throw new Error(`answered ${response.status}`)
  return await response.json() as T
}

interface FreeBusy { calendars?: Record<string, { busy?: { start: string, end: string }[], errors?: unknown[] }> }

/** Google: the primary calendar's busy stretches, asked in spans of at most sixty days. */
export async function readGoogle(o: ProviderRead): Promise<ReadBlock[]> {
  const out: ReadBlock[] = []
  for (let from = o.from; from < o.to; from += GOOGLE_SPAN_MS) {
    const to = Math.min(o.to, from + GOOGLE_SPAN_MS)
    const body = { timeMin: new Date(from).toISOString(), timeMax: new Date(to).toISOString(), items: [{ id: 'primary' }] }
    const answer = await asked<FreeBusy>(GOOGLE_FREEBUSY, { method: 'POST', headers: { 'authorization': `Bearer ${o.accessToken}`, 'content-type': 'application/json' }, body: JSON.stringify(body) })
    const primary = answer.calendars?.primary
    if (!primary || primary.errors?.length) throw new Error('no free/busy for the primary calendar')
    for (const b of primary.busy ?? []) {
      const [start, end] = [Math.max(from, Date.parse(b.start)), Math.min(to, Date.parse(b.end))]
      if (end > start) out.push({ from: start, to: end, level: 'busy' })
    }
  }
  return out
}

interface GraphTime { dateTime: string }
interface GraphEvent { showAs?: string, isAllDay?: boolean, isCancelled?: boolean, responseStatus?: { response?: string }, start: GraphTime, end: GraphTime }
interface GraphPage { 'value': GraphEvent[], '@odata.nextLink'?: string }

/** Busy and out of office are busy; tentative is the connection's choice; free, elsewhere, cancelled and declined give nothing. */
function levelOf(e: GraphEvent, tentativeAs: TentativeAs): ImportedLevel | null {
  if (e.isCancelled || e.responseStatus?.response === 'declined') return null
  if (e.showAs === 'busy' || e.showAs === 'oof') return 'busy'
  return e.showAs === 'tentative' && tentativeAs !== 'ignore' ? tentativeAs : null
}

/** Graph's times are UTC as asked, with seven decimal places; an all-day event is the theatre's whole day. */
function instantOf(t: GraphTime, allDay: boolean, zone: string): number {
  return allDay ? instantOfLocal(t.dateTime.slice(0, 10), '00:00', zone) : Date.parse(`${t.dateTime.slice(0, 19)}Z`) // not-policy: the date, then the time to the second
}

/** Microsoft: the default calendar's events in the window, as times and status only. */
export async function readMicrosoft(o: ProviderRead): Promise<ReadBlock[]> {
  const query = new URLSearchParams({ startDateTime: new Date(o.from).toISOString(), endDateTime: new Date(o.to).toISOString(), $select: 'showAs,isAllDay,isCancelled,responseStatus,start,end', $top: String(MICROSOFT_PAGE) })
  const headers = { authorization: `Bearer ${o.accessToken}`, prefer: 'outlook.timezone="UTC"' }
  const out: ReadBlock[] = []
  let next: string | undefined = `${GRAPH_VIEW}?${query}`
  for (let page = 0; next && page < MICROSOFT_PAGES_MAX; page++) {
    const answer: GraphPage = await asked<GraphPage>(next, { headers })
    for (const e of answer.value) {
      const level = levelOf(e, o.tentativeAs)
      const from = Math.max(o.from, instantOf(e.start, !!e.isAllDay, o.zone))
      const to = Math.min(o.to, instantOf(e.end, !!e.isAllDay, o.zone))
      if (level && to > from) out.push({ from, to, level })
    }
    next = answer['@odata.nextLink']
  }
  return out.sort((a, b) => a.from - b.from || a.to - b.to)
}
