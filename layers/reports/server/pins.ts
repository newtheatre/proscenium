// Pins (REP-26, rule D5): a report about the whole theatre pinned to a committee post, which the
// post's handover pack runs for the committee year it hands over. A post is checked through
// core.record-resolver, so Reports never reads Governance's tables.
import { all, can, first, isEnabled, isRefusal, log, newId, nowMs, refuse, siteWords, usePoint, type Actor, type UnitView } from '#kit'
import type { RecordResolver } from '#modules/core'
import { headlineOf, viewOf, workOut, type RunQuestion } from './runs'
import { headlineRows } from './schedules'
import type { ReportView, Words } from '../shared/reports'

const POST = 'governance.post'
const MANAGE = 'reports.report.manage'
const CHOICES_MAX = 200 // not-policy: more posts than any committee has
const SYSTEM: Actor = { kind: 'system' }

interface PinRow { id: string, definition_id: string | null, report_key: string | null, post_id: string, sort: number }

const wordsOf = (words: Words) => 'key' in words ? siteWords()(words.key) : words.text
const isSaved = (report: string) => report.startsWith('rpd_')

async function postResolver(): Promise<RecordResolver | null> {
  if (!(await isEnabled('governance'))) return null
  return (await usePoint<RecordResolver>('core.record-resolver')).find(r => r.id === POST)?.value ?? null
}

/** Whether this person may pin reports: they manage reports and Governance is on to hold posts. */
export async function mayPin(actor: Actor): Promise<boolean> {
  return !!(await postResolver()) && (await can(actor, MANAGE as never)).allowed
}

/** Only a figures report about the whole theatre runs for a year without a record to choose (D5, P3). */
async function pinnable(report: string, actor: Actor): Promise<ReportView> {
  const view = await viewOf(report, actor, {})
  if (view.kind === 'people') refuse('reports.people.not-shareable', 'A report about named people is never pinned.', { status: 422 })
  if (view.scopeKind !== 'none') refuse('reports.pin.needs-whole-theatre', 'Only a report about the whole theatre can be pinned, because the handover pack runs it for the post\'s year.', { status: 422, remedy: 'Save a copy about the whole theatre and pin that.' })
  return view
}

/** The posts a report is pinned to, and the posts it could be pinned to. */
export async function pinsOf(report: string, actor: Actor): Promise<{ pins: { id: string, postId: string, post: string }[], posts: { id: string, title: string }[] }> {
  const resolver = await postResolver() ?? refuse('reports.pin.no-posts', 'Turn Governance on to pin reports to committee posts.', { status: 409 })
  await pinnable(report, actor)
  const rows = await all<PinRow>(`SELECT * FROM reports_pins WHERE ${isSaved(report) ? 'definition_id' : 'report_key'} = ? ORDER BY created_at`, report)
  const pins = await Promise.all(rows.map(async r => ({ id: r.id, postId: r.post_id, post: (await resolver.resolve(r.post_id))?.title ?? '' })))
  return { pins, posts: await resolver.choices?.(CHOICES_MAX) ?? [] }
}

export async function addPin(unit: UnitView, actor: Actor, input: { report: string, postId: string }): Promise<{ id: string }> {
  const resolver = await postResolver() ?? refuse('reports.pin.no-posts', 'Turn Governance on to pin reports to committee posts.', { status: 409 })
  await pinnable(input.report, actor)
  if (!(await resolver.resolve(input.postId))) refuse('reports.pin.unknown-post', 'There is no such committee post.', { status: 422, fields: { postId: 'Choose a post.' } })
  const id = newId('rpp')
  const saved = isSaved(input.report)
  unit.add({
    sql: `INSERT INTO reports_pins (id, definition_id, report_key, post_id, sort, pinned_by, created_at)
      SELECT ?1, ?2, ?3, ?4, (SELECT coalesce(max(sort) + 1, 0) FROM reports_pins WHERE post_id = ?4), ?5, ?6
      WHERE NOT EXISTS (SELECT 1 FROM reports_pins WHERE post_id = ?4 AND ${saved ? 'definition_id = ?2' : 'report_key = ?3'})`,
    params: [id, saved ? input.report : null, saved ? null : input.report, input.postId, actor.accountId!, nowMs()],
  }).expect(1, { code: 'reports.pin.already', reason: 'This report is already pinned to that post.' })
  unit.audit({ action: 'create', record: ['reports.pin', id], detail: { report: input.report, postId: input.postId } })
  return { id }
}

export async function removePin(unit: UnitView, id: string): Promise<{ report: string, postId: string }> {
  const row = await first<PinRow>('SELECT * FROM reports_pins WHERE id = ?', id) ?? refuse('reports.pin.unknown', 'There is no such pin.', { status: 404 })
  unit.add({ sql: 'DELETE FROM reports_pins WHERE id = ?', params: [id] }).expect(1)
  unit.audit({ action: 'delete', record: ['reports.pin', id], detail: { report: row.definition_id ?? row.report_key, postId: row.post_id } })
  return { report: (row.definition_id ?? row.report_key)!, postId: row.post_id }
}

/** The posts a saved report is pinned to, named, for archiving to say so (REP-13). */
export async function pinnedPosts(definitionId: string): Promise<string[]> {
  const resolver = await postResolver()
  const rows = await all<{ post_id: string }>('SELECT post_id FROM reports_pins WHERE definition_id = ? ORDER BY created_at', definitionId)
  return Promise.all(rows.map(async r => (resolver ? (await resolver.resolve(r.post_id))?.title : null) ?? siteWords()('reports.pins.post-gone')))
}

/**
 * Each report pinned to a post, run for the committee year as the system: totals only, never a
 * person, as the section's contract asks. A report no longer offered, or archived, is left out.
 */
export async function pinnedTotals(postId: string, year: { from: string, to: string }): Promise<{ id: string, name: string, rows: { label: string, value: string }[] }[]> {
  const rows = await all<PinRow>(`SELECT p.* FROM reports_pins p LEFT JOIN reports_definitions d ON d.id = p.definition_id
    WHERE p.post_id = ? AND (p.definition_id IS NULL OR d.state = 'active') ORDER BY p.sort, p.created_at`, postId)
  const out = []
  for (const row of rows) {
    const report = (row.definition_id ?? row.report_key)!
    let view: ReportView
    try {
      view = await viewOf(report, SYSTEM, { period: 'chosen', from: year.from, to: year.to })
    }
    catch (error) {
      // A report no longer offered, or one the year cannot be read for, is left out of the pack.
      if (!isRefusal(error)) throw error
      log.warn('reports.pinned.left-out', { report, code: error.code })
      continue
    }
    if (view.kind === 'people' || view.scopeKind !== 'none') continue
    const question: RunQuestion = { source: view.source, report: view.id, name: view.name, columns: view.columns, acrossBy: undefined, filter: view.filter, keyLabels: view.keyLabels, scope: view.scope, period: view.period }
    const table = await workOut(SYSTEM, question)
    out.push({ id: view.id, name: wordsOf(view.name), rows: await headlineRows(question, headlineOf(table)) })
  }
  return out
}
