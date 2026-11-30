// Screen 4, the Season view: every performance that is not cancelled in each board space on each of the
// plan's days, counted with the minutes it fills, in one read scoped to the board's spaces by subquery.
import { all } from '#kit'
import { daysFrom } from '../shared/season'
import type { SeasonAnswer, SeasonCell } from '../shared/season'
import { boardSpaces } from './board'
import type { Plan } from './plans'
import { PERFORMABLE } from './spaces'

const minutesOf = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5)) // not-policy: HH:mm to minutes
const DAY_MINUTES = 1440 // not-policy: minutes in a day
const MINUTE = 60_000 // not-policy: milliseconds in a minute

export async function seasonView(plan: Plan): Promise<SeasonAnswer> {
  const cells = await all<SeasonCell>(`SELECT p.space_id AS spaceId, p.operating_day AS day, count(*) AS count, sum((p.ends_at - p.starts_at) / ?) AS minutes
    FROM core_performances p WHERE p.state <> 'cancelled' AND p.operating_day BETWEEN ? AND ?
      AND p.space_id IN (SELECT s.id ${PERFORMABLE} AND coalesce(pf.on_board, 1) = 1)
    GROUP BY p.space_id, p.operating_day`, MINUTE, plan.boardFrom, plan.boardTo)
  const open = (minutesOf(plan.dayEnds) - minutesOf(plan.dayStarts) + DAY_MINUTES) % DAY_MINUTES || DAY_MINUTES
  return { plan: { id: plan.id, version: plan.version, state: plan.state }, days: daysFrom(plan.boardFrom, plan.boardTo), dayMinutes: open, spaces: await boardSpaces(), cells }
}
