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
