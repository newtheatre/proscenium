// Issuing a call sheet (part 3, rules S1 to S3; RH-26): a window's drafts published in one unit, and
// one message to each person with only their own calls, drafts and already published alike.
import { sql } from 'drizzle-orm'
import { all, first, newId, nowMs, refuse, theatreTimeZone, useSetting, type Actor, type UnitView } from '#kit'
import { instantOfLocal, previousDate } from '#kit/clock'
import { notify } from '#modules/core'
import { listTeam } from '#modules/productions'
import { activeSchedule } from './schedules'
import { callTexts, lineFor, type Person } from './telling'
import { dateWords } from './words'
import type { SheetInput, SheetPreview } from '../shared/calls'

interface WindowCall { id: string, state: 'draft' | 'published', kind_slug: string, starts_at: number, ends_at: number }

/** The instants a sheet's local days run between, the last day included. */
export async function boundsOf(window: { coversFrom: string, coversTo: string }): Promise<{ from: number, to: number }> {
  const zone = await theatreTimeZone()
  return { from: instantOfLocal(window.coversFrom, '00:00', zone), to: instantOfLocal(previousDate(window.coversTo, -1), '00:00', zone) }
}

/** The calls a sheet covers: published ones, and drafts not yet started, in the window's local days. */
async function windowOf(scheduleId: string, input: SheetInput) {
  const { from, to } = await boundsOf(input)
  const at = nowMs()
  const calls = await all<WindowCall>(`SELECT c.id, c.state, t.slug AS kind_slug, c.starts_at, c.ends_at FROM rehearsals_calls c JOIN core_terms t ON t.id = c.kind_term_id
    WHERE c.schedule_id = ? AND c.starts_at >= ? AND c.starts_at < ? AND (c.state = 'published' OR (c.state = 'draft' AND c.starts_at > ?)) ORDER BY c.starts_at, c.id`, scheduleId, from, to, at)
  return { from, to, at, calls }
}

/** Each person called in the window, with their own calls in time order. */
async function calledIn(scheduleId: string, window: { from: number, to: number, calls: WindowCall[] }): Promise<Map<string, { callId: string, person: Person }[]>> {
  const rows = await all<{ call_id: string, account_id: string, from_at: number | null, until_at: number | null }>(
    `SELECT p.call_id, p.account_id, p.from_at, p.until_at FROM rehearsals_call_people p JOIN rehearsals_calls c ON c.id = p.call_id
      WHERE c.schedule_id = ? AND c.starts_at >= ? AND c.starts_at < ? AND c.state IN ('draft', 'published') ORDER BY c.starts_at, c.id`, scheduleId, window.from, window.to)
  const covered = new Set(window.calls.map(c => c.id))
  const out = new Map<string, { callId: string, person: Person }[]>()
  for (const r of rows.filter(r => covered.has(r.call_id))) out.set(r.account_id, [...out.get(r.account_id) ?? [], { callId: r.call_id, person: { accountId: r.account_id, fromAt: r.from_at, untilAt: r.until_at } }])
  return out
}

/** S3: the team members called to nothing in the window, told only while the setting is on. */
async function uncalledOf(productionId: string, called: Map<string, unknown>): Promise<string[]> {
  return await useSetting('rehearsals.sheets.tell-uncalled') ? (await listTeam(productionId)).map(m => m.accountId).filter(a => !called.has(a)) : []
}

const nextNumber = async (scheduleId: string) => (await first<{ next_sheet_number: number }>('SELECT next_sheet_number FROM rehearsals_schedules WHERE id = ?', scheduleId))!.next_sheet_number
const introOf = (input: SheetInput, words: { production: string }, from: string, to: string) => input.message ?? `Your rehearsal calls for ${words.production}, ${from} to ${to}.`
const linesOf = async (texts: Awaited<ReturnType<typeof callTexts>>, own: { callId: string, person: Person }[]) =>
  (await Promise.all(own.map(o => lineFor(texts.get(o.callId)!, o.person)))).map(line => `• ${line}`).join('\n')

/** P5: what issuing would do, changing nothing: the counts, and the first person's own message. */
export async function previewSheet(productionId: string, input: SheetInput): Promise<SheetPreview> {
  const schedule = await activeSchedule(productionId)
  const window = await windowOf(schedule.id, input)
  const called = await calledIn(schedule.id, window)
  const counts = { number: await nextNumber(schedule.id), calls: window.calls.length, drafts: window.calls.filter(c => c.state === 'draft').length, people: called.size + (await uncalledOf(productionId, called)).length }
  const [firstCalled] = called
  if (!firstCalled) return { ...counts, sample: null }
  const [accountId, own] = firstCalled
  const texts = await callTexts(own.map(o => o.callId))
  const [fromWords, toWords, person] = await Promise.all([dateWords(input.coversFrom), dateWords(input.coversTo), first<{ name: string }>('SELECT name FROM core_accounts WHERE id = ?', accountId)])
  return { ...counts, sample: { name: person?.name ?? '', intro: introOf(input, texts.values().next().value!.words, fromWords, toWords), calls: await linesOf(texts, own) } }
}

/** S1 to S3: publishes the window's drafts, records the sheet and tells each person their own calls. */
export async function issueSheet(unit: UnitView, actor: Actor, productionId: string, input: SheetInput): Promise<{ sheetId: string, number: number, published: number, told: number }> {
  const schedule = await activeSchedule(productionId)
  const window = await windowOf(schedule.id, input)
  const { from, to, at, calls } = window
  if (!calls.length) refuse('rehearsals.sheet.empty', 'There are no calls to issue between these dates.', { status: 422, remedy: 'Make the calls first, or choose other dates.' })
  const drafts = calls.filter(c => c.state === 'draft')
  const number = await nextNumber(schedule.id)
  const sheetId = newId('rhsh')
  const called = await calledIn(schedule.id, window)
  const uncalled = await uncalledOf(productionId, called)

  const changed = { code: 'rehearsals.sheet.changed', reason: 'The schedule changed while the sheet was being issued, so nothing was sent.', remedy: 'Reload and issue it again.' }
  unit.add(sql`UPDATE rehearsals_schedules SET next_sheet_number = next_sheet_number + 1, updated_at = ${at} WHERE id = ${schedule.id} AND next_sheet_number = ${number}`).expect(1, changed)
  unit.add(sql`INSERT INTO rehearsals_sheets (id, schedule_id, number, covers_from, covers_to, message, issued_by, issued_at, calls_published, people_told, created_at)
    VALUES (${sheetId}, ${schedule.id}, ${number}, ${input.coversFrom}, ${input.coversTo}, ${input.message}, ${actor.accountId!}, ${at}, ${drafts.length}, ${called.size + uncalled.length}, ${at})`)
  if (drafts.length) {
    unit.add(sql`UPDATE rehearsals_calls SET state = 'published', published_at = ${at}, sheet_id = ${sheetId}, updated_at = ${at}
      WHERE schedule_id = ${schedule.id} AND state = 'draft' AND starts_at >= ${from} AND starts_at < ${to} AND starts_at > ${at}`).expect(drafts.length, changed)
    unit.announce('rehearsals.call.published', drafts.map(c => ({ payload: { callId: c.id, productionId, kindSlug: c.kind_slug, startsAt: c.starts_at, endsAt: c.ends_at, sheetId }, record: ['rehearsals.call', c.id] as [string, string] })))
  }
  unit.add(sql`UPDATE rehearsals_call_people SET told_version = (SELECT version FROM rehearsals_calls c WHERE c.id = rehearsals_call_people.call_id), updated_at = ${at}
    WHERE call_id IN (SELECT id FROM rehearsals_calls WHERE schedule_id = ${schedule.id} AND state = 'published' AND starts_at >= ${from} AND starts_at < ${to})`)
  await tellSheet(unit, { scheduleId: schedule.id, sheetId, number, input, called, uncalled, callIds: calls.map(c => c.id) })
  unit.audit({ action: 'create', record: ['rehearsals.schedule', schedule.id], detail: { sheet: sheetId, number, published: drafts.length, told: called.size + uncalled.length } })
  return { sheetId, number, published: drafts.length, told: called.size + uncalled.length }
}

interface Telling { scheduleId: string, sheetId: string, number: number, input: SheetInput, called: Map<string, { callId: string, person: Person }[]>, uncalled: string[], callIds: string[] }

/** S2, S3: one message each, set-wise; the covering note first, then the person's own calls. */
async function tellSheet(unit: UnitView, t: Telling): Promise<void> {
  if (!t.called.size && !t.uncalled.length) return
  const texts = await callTexts(t.callIds)
  const [fromWords, toWords] = await Promise.all([dateWords(t.input.coversFrom), dateWords(t.input.coversTo)])
  const words = texts.values().next().value!.words
  const to = await Promise.all([...t.called].map(async ([accountId, own]) => ({
    accountId,
    variables: { calls: await linesOf(texts, own) },
  })))
  const none = `You are not called between ${fromWords} and ${toWords}.`
  await notify(unit, 'rehearsals.sheet.yours', {
    to: [...to, ...t.uncalled.map(accountId => ({ accountId, variables: { calls: none } }))],
    variables: { production: words.production, number: String(t.number), intro: introOf(t.input, words, fromWords, toWords), slug: words.slug },
    dedupeKey: `sheet:${t.sheetId}`,
    subject: ['rehearsals.schedule', t.scheduleId],
  })
}
