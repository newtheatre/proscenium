// T4, pure: the dates a term of office takes, as theatre-local YYYY-MM-DD text.
import { previousDate } from '#kit/clock'
import type { PostRow } from '../shared/governance'

export const addDays = (date: string, days: number) => previousDate(date, -days)

/** T4, pure: the planned last day a new term gets from its post's rule; a year end is `MM-DD`. */
export function defaultEnd(post: Pick<PostRow, 'termRule' | 'termDays'>, startsOn: string, yearEnd: string | null): string | null {
  if (post.termRule === 'open') return null
  if (post.termRule === 'days') return addDays(startsOn, post.termDays! - 1)
  const thisYear = `${startsOn.slice(0, 4)}-${yearEnd}`
  return thisYear >= startsOn ? thisYear : `${Number(startsOn.slice(0, 4)) + 1}-${yearEnd}` // not-policy: the next calendar year
}

/** The latest committee year end before `on`; a year end is `MM-DD`. */
export function lastYearEnd(on: string, yearEnd: string): string {
  const thisYear = `${on.slice(0, 4)}-${yearEnd}`
  return thisYear < on ? thisYear : `${Number(on.slice(0, 4)) - 1}-${yearEnd}` // not-policy: the previous calendar year
}

/** GV-05.3, pure: whether a body's list may be out of date: past the grace after the last year end, with no term of the new year. */
export function mayBeOutOfDate(on: string, yearEnd: string, graceDays: number, latestStart: string | null): boolean {
  const ended = lastYearEnd(on, yearEnd)
  return on > addDays(ended, graceDays) && !(latestStart && latestStart > ended)
}
