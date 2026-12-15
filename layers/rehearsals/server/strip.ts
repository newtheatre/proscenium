// F2 for the planner's strip: Availability's levels for the team over each day's usual call time, one
// read for the week; only busy counts, maybe and unknown show nothing, and reasons never leave here.
import { theatreTimeZone, useSetting, type Actor } from '#kit'
import { instantOfLocal, previousDate } from '#kit/clock'
import { levels, type LevelBlock } from '#modules/availability'
import { listTeam } from '#modules/productions'
import { getSchedule } from './schedules'
import type { StripPerson, StripWeek } from '../shared/strip'

const WEEK = 7 // not-policy: the days of a week

export interface CallWindow { day: string, from: number, until: number }

/** One person's blocks of a level against a window, or null when none overlaps it. */
export function wordFor(blocks: LevelBlock[], window: { from: number, until: number }, level: 'busy' | 'maybe' = 'busy'): Pick<StripPerson, 'word' | 'from' | 'until'> | null {
  const { from, until } = window
  const over = blocks.filter(b => b.level === level && b.from < until && b.to > from)
  if (!over.length) return null
  const start = Math.min(...over.map(b => b.from))
  const end = Math.max(...over.map(b => b.to))
  if (start <= from && end >= until) return { word: 'out', from: null, until: null }
  if (start <= from) return { word: 'late', from: null, until: end }
  if (end >= until) return { word: 'leaves', from: start, until: null }
  return { word: 'away', from: start, until: end }
}

/** The usual call time on each of `count` days from `first`: the schedule's, else the settings'. */
export async function callWindows(productionId: string, first: string, count: number): Promise<CallWindow[]> {
  const schedule = await getSchedule(productionId)
  const start = schedule?.defaultStart ?? await useSetting('rehearsals.calls.default-start') as string
  const length = schedule?.defaultLengthMinutes ? schedule.defaultLengthMinutes * 60_000 : await useSetting('rehearsals.calls.default-length') as number * 1000 // not-policy: minutes and seconds to milliseconds
  const zone = await theatreTimeZone()
  return Array.from({ length: count }, (_, i) => previousDate(first, -i)).map(day => ({ day, from: instantOfLocal(day, start, zone) })).map(d => ({ ...d, until: d.from + length }))
}

/** The production's team, each once, by name. */
export async function teamByName(productionId: string): Promise<[string, string][]> {
  return [...new Map((await listTeam(productionId)).map(m => [m.accountId, m.name])).entries()].sort((a, b) => a[1].localeCompare(b[1]))
}

/** The seven days from `first`, each with who is busy over the schedule's usual call time that day. */
export async function stripFor(viewer: Actor, productionId: string, first: string): Promise<StripWeek> {
  const days = await callWindows(productionId, first, WEEK)
  const team = await teamByName(productionId)
  if (!team.length) return { days: days.map(d => ({ day: d.day, people: [] })), hidden: 0 }
  const { blocks, hidden } = await levels({ accountIds: team.map(([id]) => id) }, days[0]!.from, days.at(-1)!.until, viewer)
  return {
    hidden,
    days: days.map(d => ({
      day: d.day,
      people: team.flatMap(([accountId, name]) => {
        const word = wordFor(blocks.filter(b => b.accountId === accountId), d)
        return word ? [{ accountId, name, ...word }] : []
      }),
    })),
  }
}
