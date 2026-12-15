// P4 (RH-24, RH-20; rules F1 and F2): the team's availability over the rehearsal period, a cell a day
// against the usual call time, and the schedule's one availability request, opened and closed here.
import { refuse, type Actor, type UnitView, wordsFrom } from '#kit'
import { levels, openRequest, closeRequest, requestStatus, type LevelBlock } from '#modules/availability'
import { getProduction } from '#modules/core'
import { activeSchedule, getSchedule } from './schedules'
import { callWindows, teamByName, wordFor, type CallWindow } from './strip'
import type { AvailabilityGrid, GridCell, GridRequest } from '../shared/availability-grid'
import catalogue from '../i18n/en-GB.json'

const say = wordsFrom(catalogue)
const SPAN = 28 // not-policy: four weeks fit one read of Availability's 62-day window
const sourceOf = (scheduleId: string) => `rehearsals.schedule:${scheduleId}`
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000) // not-policy: a day

/** The cell for one person on one day: busy, then maybe, worded with its reason; else unknown or free. */
function cellOf(blocks: LevelBlock[], window: CallWindow): GridCell {
  for (const level of ['busy', 'maybe'] as const) {
    const word = wordFor(blocks, window, level)
    if (!word) continue
    const reason = blocks.find(b => b.level === level && b.from < window.until && b.to > window.from && b.reason)?.reason
    return { level, ...word, ...(reason ? { reason } : {}) }
  }
  const over = blocks.some(b => b.level === 'unknown' && b.from < window.until && b.to > window.from)
  return { level: over || !blocks.length ? 'unknown' : 'free' }
}

async function requestOf(scheduleId: string, viewer: Actor): Promise<GridRequest | null> {
  const status = await requestStatus(sourceOf(scheduleId), viewer)
  return status ? { state: status.state, dueOn: status.dueOn, counts: status.counts } : null
}

/** Up to four weeks of the period from `from`, for every team member the viewer may plan for. */
export async function gridFor(viewer: Actor, productionId: string, from: string): Promise<AvailabilityGrid> {
  const schedule = await getSchedule(productionId) ?? refuse('rehearsals.no-schedule', 'This production has no rehearsal schedule yet.', { status: 409, remedy: 'Set the rehearsal period first.' })
  if (from < schedule.firstDate || from > schedule.lastDate) refuse('rehearsals.availability.outside', 'That day is outside the rehearsal period.', { status: 422 })
  const windows = await callWindows(productionId, from, Math.min(SPAN, daysBetween(from, schedule.lastDate) + 1))
  const team = await teamByName(productionId)
  const read = team.length ? await levels({ accountIds: team.map(([id]) => id) }, windows[0]!.from, windows.at(-1)!.until, viewer) : { blocks: [], hidden: 0 }
  const shown = new Set(read.blocks.map(b => b.accountId))
  return {
    period: { first: schedule.firstDate, last: schedule.lastDate },
    days: windows.map(w => w.day),
    people: team.filter(([id]) => shown.has(id)).map(([accountId, name]) => {
      const own = read.blocks.filter(b => b.accountId === accountId)
      return { accountId, name, cells: windows.map(w => cellOf(own, w)) }
    }),
    hidden: read.hidden,
    request: await requestOf(schedule.id, viewer),
  }
}

/** F1: asks everyone on the team for their availability over the period by a date. One request at a time. */
export async function askTeam(unit: UnitView, actor: Actor, productionId: string, input: { dueOn: string, message: string | null }): Promise<{ asked: number }> {
  const schedule = await activeSchedule(productionId)
  if ((await requestOf(schedule.id, actor))?.state === 'open') refuse('rehearsals.availability.asked', 'The team has already been asked.', { status: 409, remedy: 'Close the request before asking again.' })
  const production = await getProduction(productionId)
  const team = await teamByName(productionId)
  const { asked } = await openRequest(unit, {
    sourceRef: sourceOf(schedule.id), groupIds: [], accountIds: team.map(([id]) => id), from: schedule.firstDate, to: schedule.lastDate,
    dueOn: input.dueOn, title: say('rehearsals.availability.request-title', { production: production?.title ?? '' }), message: input.message, openedBy: actor.accountId!,
  })
  unit.audit({ action: 'update', record: ['rehearsals.schedule', schedule.id], detail: { availabilityAsked: asked } })
  return { asked }
}

/** F1: closing stops the reminders; people can still say when they are free. */
export async function closeAsk(unit: UnitView, productionId: string): Promise<void> {
  const schedule = await getSchedule(productionId) ?? refuse('rehearsals.no-schedule', 'This production has no rehearsal schedule yet.', { status: 409 })
  await closeRequest(unit, sourceOf(schedule.id))
  unit.audit({ action: 'update', record: ['rehearsals.schedule', schedule.id], detail: { availabilityClosed: true } })
}
