// The board's read (PP-03, rules O1 to O4 and W12): every board space's time over up to fourteen
// operating days in one call, from the occupancy service, with this plan's own placements marked
// so the screen draws them in front and everything else grey behind.
import { all, refuse, usePoint } from '#kit'
import type { Actor } from '#kit'
import { instantOfLocal, localDateOf, previousDate } from '#kit/clock'
import { dayRule } from '#modules/core'
import { occupancy } from '#modules/occupancy'
import { BOARD_MAX_DAYS } from '../shared/board'
import type { BoardDay, BoardItem, BoardSpace } from '../shared/board'
import type { Plan } from './plans'
import type { BoardDayChoice, BoardDays } from './points/board-days'
import { BOARD_ORDER, PERFORMABLE } from './spaces'
import { contextsFor } from './warning-context'
import { preferMet, warningsIn } from './warnings'

const BOARD_MAX_SPACES = 30 // not-policy: occupancy's own bound (O3)

const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) // not-policy: a day in milliseconds

/** The spaces a show can be put in that are on the board, in its order (screen 11). */
export function boardSpaces(): Promise<BoardSpace[]> {
  return all<BoardSpace>(`SELECT s.id, s.name, v.name AS venue, s.exclusive ${PERFORMABLE} AND coalesce(pf.on_board, 1) = 1
    ${BOARD_ORDER} LIMIT ${BOARD_MAX_SPACES}`)
}

/** The fourteen-day stretch of the plan's board holding a day, counted from the board's first day, and the days either side of it. */
export function chunkAround(plan: Plan, day: string): { from: string, to: string, before: string | null, after: string | null } {
  const wanted = day < plan.boardFrom ? plan.boardFrom : day > plan.boardTo ? plan.boardTo : day
  const offset = daysBetween(plan.boardFrom, wanted)
  const from = previousDate(plan.boardFrom, -(offset - (offset % BOARD_MAX_DAYS)))
  const last = previousDate(from, -(BOARD_MAX_DAYS - 1))
  const to = last > plan.boardTo ? plan.boardTo : last
  return { from, to, before: from > plan.boardFrom ? previousDate(from) : null, after: to < plan.boardTo ? previousDate(to, -1) : null }
}

/** One operating day with the plan's first and last hour as instants. */
function boardDay(plan: Plan, day: string, timeZone: string): BoardDay {
  const start = instantOfLocal(day, plan.dayStarts, timeZone)
  const end = plan.dayEnds === '00:00' ? instantOfLocal(previousDate(day, -1), '00:00', timeZone) : instantOfLocal(day, plan.dayEnds, timeZone)
  return { day, start, end }
}

/** PP-19: a drop-in's opening hours, the board's day hours of the day an instant falls in (the day before, past midnight). */
export async function openingAround(plan: Plan, at: number): Promise<{ start: number, end: number }> {
  const timeZone = await timeZoneOf()
  const day = localDateOf(at, timeZone)
  const before = boardDay(plan, previousDate(day), timeZone)
  return at < before.end ? before : boardDay(plan, day, timeZone)
}

/** PP-19: a drop-in's opening hours on a given day. */
export async function openingOn(plan: Plan, day: string): Promise<{ start: number, end: number }> {
  return boardDay(plan, day, await timeZoneOf())
}

const timeZoneOf = async () => (await dayRule() ?? refuse('core.locale.time-zone-unset', 'The theatre\'s time zone has not been set yet.', { status: 409 })).timeZone

/** The board's days: each operating day with the plan's first and last hour as instants. */
export async function boardDays(plan: Plan, from: string, to: string): Promise<BoardDay[]> {
  if (to < from) refuse('programme-planning.board.window', 'The last day must be on or after the first.', { status: 422 })
  if (daysBetween(from, to) >= BOARD_MAX_DAYS) refuse('programme-planning.board.too-long', `Ask for at most ${BOARD_MAX_DAYS} days at a time.`, { status: 422 })
  const timeZone = await timeZoneOf()
  const days: BoardDay[] = []
  for (let day = from; day <= to; day = previousDate(day, -1)) days.push(boardDay(plan, day, timeZone))
  return days
}

/** PP-29: the season's own board days from the first contributor that has any, or null for the plan's dates. */
export async function chosenDays(seasonId: string): Promise<BoardDayChoice[] | null> {
  for (const c of await usePoint<BoardDays>('programme-planning.board-days')) {
    const days = await c.value.daysFor(seasonId).catch(() => null)
    if (days?.length) return days
  }
  return null
}

/** The fourteen chosen days holding a day (or the first after it), with the chosen days either side. */
export async function chosenChunk(plan: Plan, choices: readonly BoardDayChoice[], day?: string): Promise<{ days: BoardDay[], before: string | null, after: string | null }> {
  const found = day ? choices.findIndex(c => c.day >= day) : 0
  const at = found < 0 ? choices.length - 1 : found
  const first = at - (at % BOARD_MAX_DAYS)
  const timeZone = await timeZoneOf()
  const days = choices.slice(first, first + BOARD_MAX_DAYS).map(c => ({ ...boardDay(plan, c.day, timeZone), label: c.label }))
  return { days, before: choices[first - 1]?.day ?? null, after: choices[first + BOARD_MAX_DAYS]?.day ?? null }
}

/** The days one read covers: a window asked for, else the fourteen holding a day, of the season's own days when it has them. */
export async function boardWindow(plan: Plan, ask: { day?: string, from?: string, to?: string }): Promise<{ days: BoardDay[], before: string | null, after: string | null }> {
  if (ask.from && !ask.day) return { days: await boardDays(plan, ask.from, ask.to ?? ask.from), before: null, after: null }
  const choices = await chosenDays(plan.seasonId)
  if (choices) return chosenChunk(plan, choices, ask.day)
  const chunk = chunkAround(plan, ask.day ?? plan.boardFrom)
  return { days: await boardDays(plan, chunk.from, chunk.to), before: chunk.before, after: chunk.after }
}

/** PP-18: this plan's acts in each host performance's line-up, in the line-up's order, then the candidates pencilled into it. */
async function lineUpActs(planId: string): Promise<Map<string, BoardItem['lineUp']>> {
  const rows = (await all<{ host: string, itemId: string, entryId: string, title: string, pencil: number }>(`SELECT pl.performance_id AS host, pl.line_up_item_id AS itemId, e.id AS entryId,
      coalesce(p.title, e.title) AS title, 0 AS pencil, l.sort AS sort, l.id AS tie
    FROM programme_planning_placements pl JOIN programme_planning_entries e ON e.id = pl.entry_id LEFT JOIN core_productions p ON p.id = e.production_id
    JOIN core_performance_line_ups l ON l.id = pl.line_up_item_id WHERE e.plan_id = ?
    UNION ALL SELECT c.line_up_of, c.id, e.id, e.title, 1, c.created_at, c.id FROM programme_planning_pencils c JOIN programme_planning_entries e ON e.id = c.entry_id
    WHERE e.plan_id = ? AND c.line_up_of IS NOT NULL
    ORDER BY pencil, sort, tie`, planId, planId)).map(r => ({ host: r.host, itemId: r.itemId, entryId: r.entryId, title: r.title, pencil: r.pencil === 1 }))
  const out = new Map<string, BoardItem['lineUp']>()
  for (const { host, ...act } of rows) out.set(host, [...out.get(host) ?? [], act])
  return out
}

/** What occupies each board space over the days, this plan's placements and pencils marked with their entry. */
export async function boardItems(plan: Plan, spaces: BoardSpace[], days: BoardDay[], actor: Actor): Promise<{ spaceId: string, items: BoardItem[] }[]> {
  if (!spaces.length || !days.length) return spaces.map(s => ({ spaceId: s.id, items: [] }))
  const from = Math.min(...days.map(d => d.start))
  const to = Math.max(...days.map(d => d.end))
  const taken = await occupancy({ spaceIds: spaces.map(s => s.id), from, to }, actor)
  const placed = await all<{ performance_id: string, entry_id: string, title: string }>(`SELECT pl.performance_id, e.id AS entry_id, coalesce(p.title, e.title) AS title
    FROM programme_planning_placements pl JOIN programme_planning_entries e ON e.id = pl.entry_id LEFT JOIN core_productions p ON p.id = e.production_id
    WHERE e.plan_id = ? AND pl.line_up_item_id IS NULL`, plan.id)
  const mine = new Map(placed.map(p => [p.performance_id, { entryId: p.entry_id, title: p.title }]))
  const acts = await lineUpActs(plan.id)
  const pencilled = new Map((await all<{ id: string, entry_id: string, title: string, option: number }>(`SELECT c.id, c.entry_id, e.title, c.option
    FROM programme_planning_pencils c JOIN programme_planning_entries e ON e.id = c.entry_id WHERE e.plan_id = ?`, plan.id)).map(p => [p.id, { entryId: p.entry_id, title: p.title, option: p.option }]))
  const contexts = await contextsFor(plan.id, spaces, actor, { from, to })
  return taken.map((s) => {
    const ctx = contexts.get(s.spaceId)!
    const warnings = warningsIn(s.items, ctx)
    const placement = (i: { from: number, to: number, record: { id: string } }) => {
      const p = mine.get(i.record.id)
      return p ? { ...p, warnings: warnings.get(i.record.id) ?? [], preferMet: preferMet(i, ctx.placed.get(i.record.id)) } : null
    }
    return { spaceId: s.spaceId, items: s.items.map(i => ({
      ...i,
      placement: i.record.type === 'core.performance' ? placement(i) : null,
      lineUp: i.record.type === 'core.performance' ? acts.get(i.record.id) ?? [] : [],
      pencil: i.record.type === 'programme-planning.pencil' && pencilled.has(i.record.id) ? { ...pencilled.get(i.record.id)!, warnings: warnings.get(i.record.id) ?? [] } : null,
    })) }
  })
}
