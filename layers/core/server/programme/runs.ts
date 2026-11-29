// Runs of performances (C-04). A pattern (first and last date, days of the week, times) is planned
// first: every performance it would make, each marked if it is in the past, clashes with a
// scheduled performance or another of the run, or falls in a blocking closure. The person keeps
// what they accept, and that list is saved. Within the kit's limit on rows in one unit it is saved
// whole or not at all, in one statement whose guards are predicates on the insert. A longer list
// becomes a run, which the core.create-run job saves in chunks, each its own unit and safe to
// repeat. A run that stops part way can be finished or removed. Every run keeps the pattern it was
// made from, so a whole run can be edited later: the new pattern is matched against what the run
// made, and the difference is shown (added, moved, cancelled) before anything changes.
import type { GuardQuestion } from '../points/change-guard'
import { sql, type SQL } from 'drizzle-orm'
import { all, createUnit, first, isRefusal, newId, nowMs, refuse, requireAbility, TIME_ZONE_REMEDY, useSetting } from '#kit'
import type { Actor, UnitView } from '#kit'
import { instantOfLocal } from '#kit/clock'
import { assertNoBlockingClosure, closuresBetween } from '../places/closures'
import { dayRule, operatingDayAt, type DayRule } from '../calendar'
import { cancelPerformance, changeImpact, deletePerformance, firstRefusal, noClash, performanceDefaults, reinstatePerformance, spaceFits, syncProductionDates, turnaroundMs, whyNotFree } from './performances'
import { updatePerformance } from './performances-update'

export interface RunPattern {
  venueId: string
  spaceId: string
  /** The first and last local dates, YYYY-MM-DD. */
  from: string
  to: string
  /** Each start time with the days it runs on (run presets). */
  slots?: RunSlot[]
  /** ISO weekdays: 1 is Monday, 7 is Sunday. One list for every time, as before slots. */
  days?: number[]
  /** Local start times, HH:mm. */
  times?: string[]
  /** How long each lasts, intervals included; left out, the production's running time or the setting. */
  minutes?: number | null
  /** How many minutes before each start the doors open; left out, the production's, space's or setting. */
  doorsBeforeMinutes?: number | null
}

/** Local start times, HH:mm, on ISO weekdays (1 is Monday, 7 is Sunday). */
export interface RunSlot { days: number[], times: string[] }

/** `exists`: the production already has a performance at that time, so it is on the list already. */
export type Problem = 'past' | 'exists' | 'clash' | 'closed'
export interface PlannedPerformance { startsAt: number, endsAt: number, doorsAt: number | null, operatingDay: string, problem: Problem | null, reason: string | null }

export interface RunItem { startsAt: number, endsAt: number, doorsAt: number | null }
/** What a run was made from, kept with it so it can be edited; the space is the run's own. */
export interface StoredPattern { from: string, to: string, slots: RunSlot[], minutes?: number | null, doorsBeforeMinutes?: number | null }
export interface RunInput {
  pattern?: StoredPattern
  venueId: string
  spaceId: string
  scheduled: boolean
  capacity?: number | null
  intervalCount?: number | null
  intervalMinutes?: number | null
  label?: string | null
  externalBookingUrl?: string | null
  performances: RunItem[]
}

export interface RunStatus { id: string, total: number, done: number, state: 'running' | 'stopped' | 'done' | 'removing' | 'removed', stopReason: string | null, scheduled: boolean }

interface RunRow {
  id: string
  production_id: string
  venue_id: string
  space_id: string
  scheduled: number
  capacity: number | null
  interval_count: number | null
  interval_minutes: number | null
  label: string | null
  external_booking_url: string | null
  items: string
  total: number
  done: number
  state: RunStatus['state']
  stop_reason: string | null
  pattern: string | null
}

const DAY = 86_400_000 // not-policy: milliseconds in a day
const MINUTE = 60_000 // not-policy: milliseconds in a minute
const LONGEST = 400 // not-policy: a run spans at most a little over a year of dates
const CHANGED = { code: 'core.run.changed', reason: 'A performance in the run now clashes or falls in a closure, or the space changed.', remedy: 'Check the dates again, then add the run.' }

const rows = async () => await useSetting('core.units.set-rows-limit') as number
const toStatus = (r: RunRow): RunStatus => ({ id: r.id, total: r.total, done: r.done, state: r.state, stopReason: r.stop_reason, scheduled: !!r.scheduled })

async function rule(): Promise<DayRule> {
  return await dayRule() ?? refuse('core.locale.time-zone-unset', 'The theatre\'s time zone has not been set yet.', { status: 409, remedy: TIME_ZONE_REMEDY })
}

function* dates(from: string, to: string): Generator<{ date: string, weekday: number }> {
  const start = Date.parse(`${from}T00:00:00Z`)
  const end = Date.parse(`${to}T00:00:00Z`)
  if (!(end >= start)) refuse('core.run.dates', 'The last date must be on or after the first.', { status: 422, fields: { to: 'The last date must be on or after the first.' } })
  if ((end - start) / DAY > LONGEST) refuse('core.run.too-long', `A run can span at most ${LONGEST} days.`, { status: 422, fields: { to: 'Choose a nearer last date.' } })
  for (let at = start; at <= end; at += DAY) {
    const d = new Date(at)
    yield { date: d.toISOString().slice(0, 10), weekday: d.getUTCDay() || 7 } // not-policy: Sunday is 7, ISO style
  }
}

/** The performances a pattern would make, each marked with what stands in its way. */
export async function planRun(productionId: string, pattern: RunPattern, options: { exceptRun?: string } = {}): Promise<{ performances: PlannedPerformance[], limit: number }> {
  // An edited run's own performances are what it changes, so they stand in nothing's way.
  const except = options.exceptRun ?? ''
  const production = await first<{ state: string }>('SELECT state FROM core_productions WHERE id = ?', productionId)
  if (!production) refuse('core.production.not-found', 'There is no such production.', { status: 404 })
  const space = await first<{ exclusive: number }>("SELECT exclusive FROM core_spaces WHERE id = ? AND venue_id = ? AND performable = 1 AND state = 'active'", pattern.spaceId, pattern.venueId)
  if (!space) refuse('core.performance.space-unsuitable', 'Choose a space in that venue that is in use and can hold performances.', { status: 409 })
  const day = await rule()
  const defaults = await performanceDefaults(productionId, pattern.spaceId)
  const minutes = pattern.minutes ?? defaults.runningMinutes
  const doors = (pattern.doorsBeforeMinutes ?? defaults.doorsBeforeMinutes) * MINUTE
  const gap = await turnaroundMs()
  // The times each weekday has, from every slot that names it.
  const slots = pattern.slots ?? [{ days: pattern.days ?? [], times: pattern.times ?? [] }]
  const byDay = new Map<number, Set<string>>()
  for (const slot of slots) for (const d of slot.days) for (const time of slot.times) byDay.set(d, (byDay.get(d) ?? new Set()).add(time))

  const planned: PlannedPerformance[] = []
  for (const { date, weekday } of dates(pattern.from, pattern.to)) {
    for (const time of [...byDay.get(weekday) ?? []].sort()) {
      const startsAt = instantOfLocal(date, time, day.timeZone)
      planned.push({ startsAt, endsAt: startsAt + minutes * MINUTE, doorsAt: startsAt - doors, operatingDay: operatingDayAt(startsAt, day), problem: null, reason: null })
    }
  }
  if (!planned.length) return { performances: [], limit: await rows() }

  // One read of what is already there, then every candidate is checked in memory.
  const from = planned[0]!.startsAt
  const to = Math.max(...planned.map(p => p.endsAt))
  const taken = space.exclusive
    ? await all<{ production_id: string, title: string, starts_at: number, ends_at: number }>(`SELECT o.production_id, p.title, o.starts_at, o.ends_at FROM core_performances o JOIN core_productions p ON p.id = o.production_id
        WHERE o.space_id = ? AND o.state = 'scheduled' AND o.starts_at < ? AND o.ends_at > ? AND (o.run_id IS NULL OR o.run_id <> ?)`, pattern.spaceId, to + gap, from - gap, except)
    : []
  // The production's own performances at the same times, drafts included, in any space: adding the same run twice.
  const own = new Set((await all<{ starts_at: number }>('SELECT starts_at FROM core_performances WHERE production_id = ? AND state IN (\'draft\', \'scheduled\') AND starts_at BETWEEN ? AND ? AND (run_id IS NULL OR run_id <> ?)', productionId, from, to, except)).map(r => r.starts_at))
  const closures = (await closuresBetween(from, to, { spaceId: pattern.spaceId })).filter(c => c.blocksPerformances)
  const at = nowMs()
  planned.forEach((p, i) => {
    const overlaps = (s: number, e: number, turnaround = 0) => s < p.endsAt + turnaround && e + turnaround > p.startsAt
    const clash = taken.find(t => overlaps(t.starts_at, t.ends_at, gap))
    const closure = closures.find(c => overlaps(c.startsAt, c.endsAt))
    const sibling = space.exclusive && planned.slice(0, i).some(o => !o.problem && overlaps(o.startsAt, o.endsAt, gap))
    if (p.startsAt <= at) Object.assign(p, { problem: 'past', reason: 'This time has passed.' })
    else if (own.has(p.startsAt)) Object.assign(p, { problem: 'exists', reason: 'Already on the list.' })
    else if (clash?.production_id === productionId) Object.assign(p, { problem: 'clash', reason: 'Another performance of this production is in the space then.' })
    else if (clash) Object.assign(p, { problem: 'clash', reason: `${clash.title} is already scheduled in this space then.` })
    else if (sibling) Object.assign(p, { problem: 'clash', reason: 'Another performance of this run is in the space then.' })
    else if (closure) Object.assign(p, { problem: 'closed', reason: `The space is closed then: ${closure.title}.` })
  })
  return { performances: planned, limit: await rows() }
}

function checkItems(items: RunItem[]) {
  const at = nowMs()
  if (new Set(items.map(i => i.startsAt)).size !== items.length) refuse('core.run.repeated', 'The run has two performances at the same time.', { status: 422 })
  for (const i of items) {
    if (i.endsAt <= i.startsAt) refuse('core.performance.times', 'A performance must end after it starts.', { status: 422 })
    if (i.doorsAt !== null && i.doorsAt > i.startsAt) refuse('core.performance.doors', 'Doors must open at or before the start.', { status: 422 })
    if (i.startsAt <= at) refuse('core.performance.started', 'A run cannot add a performance whose time has passed.', { status: 409 })
  }
}

/**
 * Inserts the items in one statement, each guarded as scheduling guards it, and expects every one
 * to go in. With a run id, an item the run already made is left alone, so a chunk can repeat.
 * Returns the new performances' ids.
 */
function insertItems(unit: UnitView, productionId: string, input: Omit<RunInput, 'performances'>, items: RunItem[], day: DayRule, runId: string | null, gap: number): string[] {
  const made = items.map(i => ({ id: newId('perf'), s: i.startsAt, e: i.endsAt, d: i.doorsAt, o: operatingDayAt(i.startsAt, day) }))
  const s = sql`json_extract(r.value, '$.s')`
  const e = sql`json_extract(r.value, '$.e')`
  const guards: SQL[] = [spaceFits(input.venueId, input.spaceId), sql`EXISTS (SELECT 1 FROM core_productions WHERE id = ${productionId} AND state <> 'cancelled')`]
  if (input.scheduled) guards.push(noClash(input.spaceId, s, e, { gap }), assertNoBlockingClosure(input.spaceId, s, e))
  if (runId) guards.push(sql`NOT EXISTS (SELECT 1 FROM core_performances x WHERE x.run_id = ${runId} AND x.starts_at = ${s})`)
  unit.add(sql`INSERT INTO core_performances (id, production_id, venue_id, space_id, starts_at, doors_at, ends_at, operating_day, interval_count, interval_minutes, capacity, label, external_booking_url, state, run_id, created_at)
    SELECT json_extract(r.value, '$.id'), ${productionId}, ${input.venueId}, ${input.spaceId}, ${s}, json_extract(r.value, '$.d'), ${e}, json_extract(r.value, '$.o'),
      ${input.intervalCount ?? null}, ${input.intervalMinutes ?? null}, ${input.capacity ?? null}, ${input.label ?? null}, ${input.externalBookingUrl ?? null}, ${input.scheduled ? 'scheduled' : 'draft'}, ${runId}, ${nowMs()}
    FROM json_each(${JSON.stringify(made)}) r
    WHERE ${sql.join(guards, sql` AND `)}`)
  return made.map(m => m.id)
}

function announceScheduled(unit: UnitView, productionId: string, ids: string[]) {
  unit.announce('core.performance.scheduled', ids.map(id => ({ payload: { performanceId: id, productionId, reinstated: false }, record: ['core.performance', id] as const })))
}

/**
 * C-04: saves the performances the person accepted. Within the limit, in the caller's unit, whole or
 * not at all. Over it, a run for the job, whose progress the console follows.
 */
export async function createRun(unit: UnitView, productionId: string, input: RunInput): Promise<{ created: number, ids: string[], runId: string | null } | { run: RunStatus }> {
  const items = [...input.performances].sort((a, b) => a.startsAt - b.startsAt)
  checkItems(items)
  const day = await rule()
  const limit = await rows()
  if (items.length <= limit) {
    // Saved whole, the run is recorded as done, with its pattern, so it can be edited as a whole.
    const runId = input.pattern ? newId('run') : null
    if (runId) {
      const at = nowMs()
      unit.add(sql`INSERT INTO core_performance_runs (id, production_id, venue_id, space_id, scheduled, capacity, interval_count, interval_minutes, label, external_booking_url, items, total, done, state, pattern, created_at, updated_at)
        SELECT ${runId}, ${productionId}, ${input.venueId}, ${input.spaceId}, ${input.scheduled ? 1 : 0}, ${input.capacity ?? null}, ${input.intervalCount ?? null}, ${input.intervalMinutes ?? null}, ${input.label ?? null}, ${input.externalBookingUrl ?? null},
          ${JSON.stringify(items)}, ${items.length}, ${items.length}, 'done', ${JSON.stringify(input.pattern)}, ${at}, ${at}
        WHERE ${spaceFits(input.venueId, input.spaceId)}`).expect(1, { code: 'core.performance.space-unsuitable', reason: 'Choose a space in that venue that is in use and can hold performances.' })
    }
    const ids = insertItems(unit, productionId, input, items, day, runId, await turnaroundMs())
    unit.expect(items.length, CHANGED)
    if (input.scheduled) {
      syncProductionDates(unit, productionId)
      announceScheduled(unit, productionId, ids)
    }
    unit.audit({ action: 'create', record: ['core.production', productionId], detail: { performances: items.length, scheduled: input.scheduled } })
    return { created: items.length, ids, runId }
  }
  const id = newId('run')
  const at = nowMs()
  unit.add(sql`INSERT INTO core_performance_runs (id, production_id, venue_id, space_id, scheduled, capacity, interval_count, interval_minutes, label, external_booking_url, items, total, done, state, pattern, created_at, updated_at)
    SELECT ${id}, ${productionId}, ${input.venueId}, ${input.spaceId}, ${input.scheduled ? 1 : 0}, ${input.capacity ?? null}, ${input.intervalCount ?? null}, ${input.intervalMinutes ?? null}, ${input.label ?? null}, ${input.externalBookingUrl ?? null},
      ${JSON.stringify(items)}, ${items.length}, 0, 'running', ${input.pattern ? JSON.stringify(input.pattern) : null}, ${at}, ${at}
    WHERE ${spaceFits(input.venueId, input.spaceId)}`).expect(1, { code: 'core.performance.space-unsuitable', reason: 'Choose a space in that venue that is in use and can hold performances.' })
  unit.audit({ action: 'create', record: ['core.production', productionId], detail: { run: id, performances: items.length, scheduled: input.scheduled } })
  unit.enqueue('core.create-run', { runId: id }, { dedupeKey: `${id}:0` })
  return { run: { id, total: items.length, done: 0, state: 'running', stopReason: null, scheduled: input.scheduled } }
}

const UNDO_WINDOW = 10 * MINUTE // not-policy: a little longer than the toast that offers Undo

/**
 * Undo for a run just added in one unit: its performances are removed again, drafts and scheduled
 * alike, so the list is as it was. Only within a few minutes of adding them, only while none has
 * been cancelled or moved on, and only when no module refuses (as for a cancel); anything that has
 * come to depend on one (a sale, a bar opening) keeps it, and the whole undo is refused.
 */
export async function undoAdded(unit: UnitView, productionId: string, ids: string[], actor: Actor): Promise<{ removed: number }> {
  const unique = [...new Set(ids)]
  const list = JSON.stringify(unique)
  const found = await all<{ id: string, state: string, created_at: number }>('SELECT id, state, created_at FROM core_performances WHERE production_id = ? AND id IN (SELECT value FROM json_each(?))', productionId, list)
  const cutoff = nowMs() - UNDO_WINDOW
  if (found.length !== unique.length || found.some(p => (p.state !== 'draft' && p.state !== 'scheduled') || p.created_at < cutoff)) {
    refuse('core.run.undo-too-late', 'These performances have changed since they were added, so they cannot be removed in one go.', { status: 409, remedy: 'Delete or cancel them one by one.' })
  }
  const scheduled = found.filter(p => p.state === 'scheduled')
  for (const p of scheduled) {
    const refused = await firstRefusal({ record: { type: 'core.performance', id: p.id }, kind: 'cancel' }, actor)
    if (refused) refuse(refused.code, refused.reason, { status: 409, ...(refused.link ? { remedy: refused.link } : {}) })
  }
  // A run left with nothing is removed with them, so it is no longer offered for editing.
  unit.add(sql`UPDATE core_performance_runs SET state = 'removed', updated_at = ${nowMs()} WHERE production_id = ${productionId} AND state = 'done'
    AND id IN (SELECT run_id FROM core_performances WHERE id IN (SELECT value FROM json_each(${list})))
    AND NOT EXISTS (SELECT 1 FROM core_performances x WHERE x.run_id = core_performance_runs.id AND x.id NOT IN (SELECT value FROM json_each(${list})))`)
  unit.add(sql`DELETE FROM core_performances WHERE production_id = ${productionId} AND state IN ('draft', 'scheduled') AND created_at >= ${cutoff} AND id IN (SELECT value FROM json_each(${list}))`)
    .expect(unique.length, { code: 'core.run.undo-too-late', reason: 'These performances have changed since they were added, so they cannot be removed in one go.', remedy: 'Delete or cancel them one by one.' })
  if (scheduled.length) {
    syncProductionDates(unit, productionId)
    // Anyone told they were scheduled is told they are gone.
    unit.announce('core.performance.cancelled', scheduled.map(p => ({ payload: { performanceId: p.id, productionId, reason: 'other' }, record: ['core.performance', p.id] as const })))
  }
  unit.audit({ action: 'delete', record: ['core.production', productionId], detail: { performances: unique.length, undone: true } })
  return { removed: unique.length }
}

async function runRow(productionId: string, runId: string): Promise<RunRow> {
  const row = await first<RunRow>('SELECT * FROM core_performance_runs WHERE id = ? AND production_id = ?', runId, productionId)
  if (!row) refuse('core.run.not-found', 'There is no such run.', { status: 404 })
  return row
}

export async function getRun(productionId: string, runId: string): Promise<RunStatus> {
  return toStatus(await runRow(productionId, runId))
}

/** Runs not yet finished or removed, for the console to show and offer to finish or remove. */
export async function openRuns(productionId: string): Promise<RunStatus[]> {
  return (await all<RunRow>("SELECT * FROM core_performance_runs WHERE production_id = ? AND state IN ('running', 'stopped', 'removing') ORDER BY created_at, id", productionId)).map(toStatus)
}

/** Picks a stopped run up where it stopped. */
export async function finishRun(unit: UnitView, productionId: string, runId: string): Promise<RunStatus> {
  const row = await runRow(productionId, runId)
  if (row.state !== 'stopped') refuse('core.run.not-stopped', 'Only a run that stopped part way can be finished.', { status: 409 })
  unit.add(sql`UPDATE core_performance_runs SET state = 'running', stop_reason = NULL, updated_at = ${nowMs()} WHERE id = ${runId} AND state = 'stopped'`).expect(1, CHANGED)
  unit.enqueue('core.create-run', { runId }, { dedupeKey: `${runId}:${row.done}:finish:${nowMs()}` })
  return { ...toStatus(row), state: 'running', stopReason: null }
}

/**
 * Removes what a stopped run made: drafts are deleted, and scheduled performances are cancelled
 * with the reason "other", in chunks, by the same job. A module's refusal to cancel stops it again.
 */
export async function removeRun(unit: UnitView, productionId: string, runId: string): Promise<RunStatus> {
  const row = await runRow(productionId, runId)
  if (row.state !== 'stopped') refuse('core.run.not-stopped', 'Only a run that stopped part way can be removed.', { status: 409 })
  unit.add(sql`UPDATE core_performance_runs SET state = 'removing', updated_at = ${nowMs()} WHERE id = ${runId} AND state = 'stopped'`).expect(1, CHANGED)
  unit.enqueue('core.create-run', { runId }, { dedupeKey: `${runId}:remove` })
  return { ...toStatus(row), state: 'removing' }
}

/** The job's work: one chunk of a run, made or removed, then the next chunk queued. */
export async function runChunk(unit: UnitView, runId: string): Promise<void> {
  const row = await first<RunRow>('SELECT * FROM core_performance_runs WHERE id = ?', runId)
  if (!row) return
  if (row.state === 'running') return makeChunk(unit, row)
  if (row.state === 'removing') {
    unit.audit({ action: 'delete', record: ['core.production', row.production_id], detail: { runId: row.id } })
    return removeChunk(unit, row)
  }
}

async function makeChunk(unit: UnitView, row: RunRow): Promise<void> {
  const limit = await rows()
  const items = (JSON.parse(row.items) as RunItem[]).slice(row.done, row.done + limit)
  const next = row.done + items.length
  const input = { venueId: row.venue_id, spaceId: row.space_id, scheduled: !!row.scheduled, capacity: row.capacity, intervalCount: row.interval_count, intervalMinutes: row.interval_minutes, label: row.label, externalBookingUrl: row.external_booking_url }

  // The chunk is its own unit, so a refusal can still be recorded in the job's.
  const chunk = createUnit()
  const ids = items.length ? insertItems(chunk, row.production_id, input, items, await rule(), row.id, await turnaroundMs()) : []
  const starts = JSON.stringify(items.map(i => i.startsAt))
  chunk.add(sql`UPDATE core_performance_runs SET done = ${next}, state = ${next >= row.total ? 'done' : 'running'}, updated_at = ${nowMs()}
    WHERE id = ${row.id} AND state = 'running' AND done = ${row.done}
      AND (SELECT count(*) FROM core_performances WHERE run_id = ${row.id} AND starts_at IN (SELECT value FROM json_each(${starts}))) = ${items.length}`).expect(1, CHANGED)
  if (input.scheduled && ids.length) {
    syncProductionDates(chunk, row.production_id)
    // A repeated chunk inserts nothing, and its update finds done moved on, so it never commits.
    announceScheduled(chunk, row.production_id, ids)
  }
  if (next < row.total) chunk.enqueue('core.create-run', { runId: row.id }, { dedupeKey: `${row.id}:${next}` })
  chunk.audit({ action: 'create', record: ['core.production', row.production_id], detail: { runId: row.id, performances: ids.length } })
  try {
    await chunk.commit()
  }
  catch (error) {
    if (!isRefusal(error) || error.code !== CHANGED.code) throw error
    const now = await first<{ done: number, state: string }>('SELECT done, state FROM core_performance_runs WHERE id = ?', row.id)
    if (!now || now.done !== row.done || now.state !== 'running') return // another delivery made this chunk
    const why = await firstProblem(row, items)
    unit.add(sql`UPDATE core_performance_runs SET state = 'stopped', stop_reason = ${why}, updated_at = ${nowMs()} WHERE id = ${row.id} AND state = 'running' AND done = ${row.done}`)
    unit.audit({ action: 'state', record: ['core.production', row.production_id], detail: { runId: row.id, stopped: true } })
  }
}

async function firstProblem(row: RunRow, items: RunItem[]): Promise<string> {
  const fits = await first<{ ok: number }>("SELECT 1 AS ok FROM core_spaces WHERE id = ? AND venue_id = ? AND performable = 1 AND state = 'active'", row.space_id, row.venue_id)
  if (!fits) return 'The space can no longer hold performances.'
  const production = await first<{ state: string }>('SELECT state FROM core_productions WHERE id = ?', row.production_id)
  if (production?.state === 'cancelled') return 'The production was cancelled.'
  if (row.scheduled) {
    for (const i of items) {
      const why = await whyNotFree(row.space_id, i.startsAt, i.endsAt, null)
      if (why) return `${new Date(i.startsAt).toISOString().slice(0, 10)}: ${why.reason}`
    }
  }
  return 'A performance in this part of the run could not be added.'
}

async function removeChunk(unit: UnitView, row: RunRow): Promise<void> {
  const limit = await rows()
  const drafts = await all<{ id: string }>("SELECT id FROM core_performances WHERE run_id = ? AND state = 'draft' ORDER BY starts_at LIMIT ?", row.id, limit)
  if (drafts.length) {
    unit.add(sql`DELETE FROM core_performances WHERE state = 'draft' AND run_id = ${row.id} AND id IN (SELECT value FROM json_each(${JSON.stringify(drafts.map(d => d.id))}))`)
  }
  const scheduled = drafts.length < limit
    ? await all<{ id: string }>("SELECT id FROM core_performances WHERE run_id = ? AND state = 'scheduled' ORDER BY starts_at LIMIT ?", row.id, limit - drafts.length)
    : []
  // Any module may refuse a cancel (part 3): the first refusal stops the removal, with its reason.
  for (const p of scheduled) {
    const refused = await firstRefusal({ record: { type: 'core.performance', id: p.id }, kind: 'cancel' }, { kind: 'job' })
    if (refused) {
      unit.add(sql`UPDATE core_performance_runs SET state = 'stopped', stop_reason = ${refused.reason.slice(0, 300)}, updated_at = ${nowMs()} WHERE id = ${row.id} AND state = 'removing'`) // not-policy: the column's bound
      return
    }
  }
  if (scheduled.length) {
    const reason = await first<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'core.cancel-reason' AND slug = 'other'")
    if (!reason) refuse('core.run.no-reason', 'The cancel reason "other" is missing, so the run cannot be removed.', { status: 409 })
    const list = JSON.stringify(scheduled.map(p => p.id))
    unit.add(sql`UPDATE core_performances SET state = 'cancelled', cancelled_at = ${nowMs()}, cancel_reason_term_id = ${reason.id}, cancel_note = 'Removed with an unfinished run.'
      WHERE state = 'scheduled' AND run_id = ${row.id} AND id IN (SELECT value FROM json_each(${list}))`).expect(scheduled.length, CHANGED)
    unit.announce('core.performance.cancelled', scheduled.map(p => ({ payload: { performanceId: p.id, productionId: row.production_id, reason: 'other' }, record: ['core.performance', p.id] as const })))
    syncProductionDates(unit, row.production_id)
  }
  const more = drafts.length + scheduled.length === limit
  unit.add(sql`UPDATE core_performance_runs SET state = ${more ? 'removing' : 'removed'}, updated_at = ${nowMs()} WHERE id = ${row.id} AND state = 'removing'`).expect(1, CHANGED)
  if (more) unit.enqueue('core.create-run', { runId: row.id }, { dedupeKey: `${row.id}:remove:${nowMs()}` })
}

// ---------------------------------------------------------------------------------------------
// Editing a whole run ("Edit the run")

/** A run that can be edited: done, with its pattern, and with performances still to come. */
export interface EditableRun { id: string, venueId: string, spaceId: string, scheduled: boolean, pattern: StoredPattern, count: number, performanceIds: string[] }

export async function editableRuns(productionId: string): Promise<EditableRun[]> {
  const found = await all<RunRow & { count: number }>(`SELECT r.*, (SELECT count(*) FROM core_performances o WHERE o.run_id = r.id AND o.state IN ('draft', 'scheduled') AND o.starts_at > ?) AS count
    FROM core_performance_runs r WHERE r.production_id = ? AND r.state = 'done' AND r.pattern IS NOT NULL ORDER BY r.created_at, r.id`, nowMs(), productionId)
  const live = found.filter(r => r.count > 0)
  const members = live.length ? await all<{ id: string, run_id: string }>('SELECT id, run_id FROM core_performances WHERE run_id IN (SELECT value FROM json_each(?))', JSON.stringify(live.map(r => r.id))) : []
  return live.map(r => ({ id: r.id, venueId: r.venue_id, spaceId: r.space_id, scheduled: !!r.scheduled, pattern: JSON.parse(r.pattern!) as StoredPattern, count: r.count, performanceIds: members.filter(m => m.run_id === r.id).map(m => m.id) }))
}

interface Existing { id: string, state: 'draft' | 'scheduled', starts_at: number, ends_at: number, doors_at: number | null, operating_day: string, venue_id: string, space_id: string }
export interface RunMove { performanceId: string, state: 'draft' | 'scheduled', startsAt: number, toStartsAt: number, toEndsAt: number, toDoorsAt: number | null, problem: Problem | null, reason: string | null }
export interface RunRemoval { performanceId: string, state: 'draft' | 'scheduled', startsAt: number }
export interface RunChange {
  add: PlannedPerformance[]
  move: RunMove[]
  remove: RunRemoval[]
  /** Performances the new pattern leaves exactly as they are. */
  keep: number
  /** What the changes to scheduled performances touch, from every module, once each. */
  lines: string[]
  refusal: { code: string, reason: string, link: string | null, question: GuardQuestion | null } | null
  limit: number
}
export interface RunEditInput { venueId: string, spaceId: string, pattern: StoredPattern }

async function editableRow(productionId: string, runId: string): Promise<RunRow & { pattern: string }> {
  const row = await runRow(productionId, runId)
  if (row.state !== 'done' || !row.pattern) refuse('core.run.not-editable', 'Only a run that was added whole can be edited as a run.', { status: 409, remedy: 'Edit its performances one by one instead.' })
  return row as RunRow & { pattern: string }
}

/**
 * Matches a new pattern against what the run made. A performance at a time the pattern still has is
 * kept (or moved, when its space, end or doors change); the rest are paired in time order with the
 * pattern's new times on the same day and moved; what is left of the pattern is added and what is
 * left of the run is removed: a draft deleted, a scheduled performance cancelled.
 */
async function matchRun(productionId: string, row: RunRow, input: RunEditInput, actor: Actor): Promise<RunChange & { existing: Existing[] }> {
  const existing = await all<Existing>(`SELECT id, state, starts_at, ends_at, doors_at, operating_day, venue_id, space_id FROM core_performances
    WHERE run_id = ? AND production_id = ? AND state IN ('draft', 'scheduled') AND starts_at > ? ORDER BY starts_at`, row.id, productionId, nowMs())
  const { performances: planned, limit } = await planRun(productionId, { venueId: input.venueId, spaceId: input.spaceId, ...input.pattern }, { exceptRun: row.id })
  const unmatched = new Set(existing.map(e => e.id))
  const free = new Set(planned.map((_, i) => i))
  const move: RunMove[] = []
  let keep = 0
  const pair = (e: Existing, i: number) => {
    const p = planned[i]!
    unmatched.delete(e.id)
    free.delete(i)
    const same = p.startsAt === e.starts_at && p.endsAt === e.ends_at && p.doorsAt === e.doors_at && input.spaceId === e.space_id && input.venueId === e.venue_id
    if (same) keep++
    // A problem at the new time (a clash, a closure) leaves the performance where it is.
    else move.push({ performanceId: e.id, state: e.state, startsAt: e.starts_at, toStartsAt: p.startsAt, toEndsAt: p.endsAt, toDoorsAt: p.doorsAt, problem: p.problem, reason: p.reason })
  }
  for (const e of existing) {
    const i = planned.findIndex((p, n) => free.has(n) && p.startsAt === e.starts_at)
    if (i >= 0) pair(e, i)
  }
  for (const e of existing.filter(x => unmatched.has(x.id))) {
    const i = planned.findIndex((p, n) => free.has(n) && p.operatingDay === e.operating_day && p.problem !== 'past')
    if (i >= 0) pair(e, i)
  }
  const add = planned.filter((_, i) => free.has(i) && planned[i]!.problem !== 'past')
  const remove: RunRemoval[] = existing.filter(e => unmatched.has(e.id)).map(e => ({ performanceId: e.id, state: e.state, startsAt: e.starts_at }))

  // Each change to a scheduled performance is put to every module, as one change at a time would be.
  const lines = new Set<string>()
  let refusal: RunChange['refusal'] = null
  const ask = async (change: Parameters<typeof changeImpact>[0]) => {
    for (const line of await changeImpact(change, actor)) lines.add(line)
    const refused = refusal ? null : await firstRefusal(change, actor)
    if (refused) refusal = { code: refused.code, reason: refused.reason, link: refused.link ?? null, question: refused.question ?? null }
  }
  for (const m of move.filter(x => x.state === 'scheduled' && !x.problem)) {
    const e = existing.find(x => x.id === m.performanceId)!
    const to = { startsAt: m.toStartsAt, endsAt: m.toEndsAt, venueId: input.venueId, spaceId: input.spaceId, capacity: row.capacity }
    if (m.toStartsAt !== e.starts_at || m.toEndsAt !== e.ends_at) await ask({ record: { type: 'core.performance', id: e.id }, kind: 'reschedule', to })
    if (input.spaceId !== e.space_id) await ask({ record: { type: 'core.performance', id: e.id }, kind: 'move', to })
  }
  for (const x of remove.filter(x => x.state === 'scheduled')) await ask({ record: { type: 'core.performance', id: x.performanceId }, kind: 'cancel' })
  return { add, move, remove, keep, lines: [...lines], refusal, limit, existing }
}

/** What editing the run to a new pattern would add, move and remove, for the person to check first. */
export async function planRunEdit(productionId: string, runId: string, input: RunEditInput, actor: Actor): Promise<RunChange> {
  const row = await editableRow(productionId, runId)
  const { existing: _, ...change } = await matchRun(productionId, row, input, actor)
  return change
}

const TOO_MANY = { code: 'core.run.edit-too-big', reason: 'That changes too many performances to do in one go.', remedy: 'Change a shorter stretch of the run at a time.' }
const STALE = { code: 'core.run.changed', reason: 'The run has changed since you checked the changes.', remedy: 'Check the changes again, then apply them.' }
const STEP_COST = 3 // not-policy: statements a move or cancel adds to the unit, about

export interface RunEditAnswer {
  added: string[]
  moved: { id: string, startsAt: number, endsAt: number, doorsAt: number | null, venueId: string, spaceId: string }[]
  cancelled: string[]
  deleted: RunItem[]
  venueId: string
  spaceId: string
  pattern: StoredPattern
}

/**
 * Applies a run's new pattern in one unit: removals first (so their times are free), then moves,
 * the latest first when the run moves later and the earliest first when it moves earlier, then the
 * additions. The answer is what Undo needs to put it all back.
 */
export async function editRun(unit: UnitView, productionId: string, runId: string, input: RunEditInput & { seen: { add: number, move: number, remove: number } }, actor: Actor): Promise<RunEditAnswer> {
  const row = await editableRow(productionId, runId)
  const change = await matchRun(productionId, row, input, actor)
  const adds = change.add.filter(p => !p.problem)
  const moves = change.move.filter(m => !m.problem)
  if (adds.length !== input.seen.add || moves.length !== input.seen.move || change.remove.length !== input.seen.remove) refuse(STALE.code, STALE.reason, { status: 409, remedy: STALE.remedy })
  if (change.refusal) refuse(change.refusal.code, change.refusal.reason, { status: 409, ...(change.refusal.link ? { remedy: change.refusal.link } : {}) })
  if (adds.length + (moves.length + change.remove.length) * STEP_COST > change.limit) refuse(TOO_MANY.code, TOO_MANY.reason, { status: 422, remedy: TOO_MANY.remedy })
  if (change.remove.some(x => x.state === 'scheduled')) await requireAbility(actor, 'core.performance.cancel', ['core.production', productionId])

  const answer: RunEditAnswer = { added: [], moved: [], cancelled: [], deleted: [], venueId: row.venue_id, spaceId: row.space_id, pattern: JSON.parse(row.pattern) as StoredPattern }
  const removing = change.remove
  if (removing.some(x => x.state === 'scheduled')) {
    const reason = await first<{ id: string }>("SELECT id FROM core_terms WHERE vocabulary_key = 'core.cancel-reason' AND slug = 'other'")
    if (!reason) refuse('core.run.no-reason', 'The cancel reason "other" is missing, so the run cannot be changed.', { status: 409 })
    for (const x of removing.filter(r => r.state === 'scheduled')) {
      await cancelPerformance(unit, x.performanceId, { reasonTermId: reason.id, note: 'Removed when the run was edited.' }, actor)
      answer.cancelled.push(x.performanceId)
    }
  }
  for (const x of removing.filter(r => r.state === 'draft')) {
    const e = change.existing.find(p => p.id === x.performanceId)!
    await deletePerformance(unit, x.performanceId)
    answer.deleted.push({ startsAt: e.starts_at, endsAt: e.ends_at, doorsAt: e.doors_at })
  }
  const later = moves.reduce((n, m) => n + Math.sign(m.toStartsAt - m.startsAt), 0) > 0
  for (const m of [...moves].sort((a, b) => later ? b.startsAt - a.startsAt : a.startsAt - b.startsAt)) {
    const e = change.existing.find(p => p.id === m.performanceId)!
    await updatePerformance(unit, m.performanceId, { venueId: input.venueId, spaceId: input.spaceId, startsAt: m.toStartsAt, endsAt: m.toEndsAt, doorsAt: m.toDoorsAt }, actor)
    answer.moved.push({ id: e.id, startsAt: e.starts_at, endsAt: e.ends_at, doorsAt: e.doors_at, venueId: e.venue_id, spaceId: e.space_id })
  }
  if (adds.length) {
    const scheduled = !!row.scheduled
    const ids = insertItems(unit, productionId, { venueId: input.venueId, spaceId: input.spaceId, scheduled, capacity: row.capacity, intervalCount: row.interval_count, intervalMinutes: row.interval_minutes, label: row.label, externalBookingUrl: row.external_booking_url },
      adds.map(({ startsAt, endsAt, doorsAt }) => ({ startsAt, endsAt, doorsAt })), await rule(), row.id, await turnaroundMs())
    unit.expect(adds.length, CHANGED)
    if (scheduled) {
      syncProductionDates(unit, productionId)
      announceScheduled(unit, productionId, ids)
    }
    answer.added = ids
  }
  unit.add(sql`UPDATE core_performance_runs SET pattern = ${JSON.stringify(input.pattern)}, venue_id = ${input.venueId}, space_id = ${input.spaceId}, updated_at = ${nowMs()} WHERE id = ${row.id} AND state = 'done'`).expect(1, CHANGED)
  unit.audit({ action: 'update', record: ['core.production', productionId], detail: { run: row.id, added: answer.added.length, moved: answer.moved.length, cancelled: answer.cancelled.length, deleted: answer.deleted.length } })
  return answer
}

/**
 * Undo for an edit of a run: what it added is removed, what it moved goes back, what it cancelled is
 * reinstated, the drafts it deleted are added again, and the run keeps its old pattern.
 */
export async function undoRunEdit(unit: UnitView, productionId: string, runId: string, input: RunEditAnswer, actor: Actor): Promise<{ undone: true }> {
  const row = await editableRow(productionId, runId)
  const ours = new Set((await all<{ id: string }>('SELECT id FROM core_performances WHERE run_id = ? AND production_id = ?', row.id, productionId)).map(r => r.id))
  const touched = [...input.added, ...input.moved.map(m => m.id), ...input.cancelled]
  if (touched.some(id => !ours.has(id))) refuse('core.run.undo-too-late', 'These performances have changed since the run was edited, so the edit cannot be undone.', { status: 409, remedy: 'Change them one by one.' })
  if (input.added.length) await undoAdded(unit, productionId, input.added, actor)
  // Moved back in the reverse of the order they were moved, then the cancelled ones reinstated.
  for (const m of [...input.moved].reverse())
    await updatePerformance(unit, m.id, { venueId: m.venueId, spaceId: m.spaceId, startsAt: m.startsAt, endsAt: m.endsAt, doorsAt: m.doorsAt }, actor)
  for (const id of input.cancelled) await reinstatePerformance(unit, id)
  if (input.deleted.length) {
    insertItems(unit, productionId, { venueId: input.venueId, spaceId: input.spaceId, scheduled: false, capacity: row.capacity, intervalCount: row.interval_count, intervalMinutes: row.interval_minutes, label: row.label, externalBookingUrl: row.external_booking_url },
      input.deleted, await rule(), row.id, await turnaroundMs())
    unit.expect(input.deleted.length, CHANGED)
  }
  unit.add(sql`UPDATE core_performance_runs SET pattern = ${JSON.stringify(input.pattern)}, venue_id = ${input.venueId}, space_id = ${input.spaceId}, updated_at = ${nowMs()} WHERE id = ${row.id}`).expect(1, CHANGED)
  unit.audit({ action: 'update', record: ['core.production', productionId], detail: { run: row.id, undone: true } })
  return { undone: true }
}
