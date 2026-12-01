// Telling acts (PP-20, PP-21, rules N1 to N8): each placement keeps what its act was last told, as space,
// start and end (and its place in a host's line-up, N7); a notice lists every slot the first time and only what changed after.
// Pencils are never told, since only placements are read here.
import { all, first, newId, nowMs, theatreTimeZone, useSetting, wordsFrom } from '#kit'
import type { UnitView } from '#kit'
import { notify, shortHash } from '#modules/core'
import catalogue from '../i18n/en-GB.json'
import { inUse } from './people'
import type { NoticeKind } from '../shared/plans'

const say = wordsFrom(catalogue)
/** What a cancelled slot's placement keeps once its act has been told. */
export const TOLD_CANCELLED = 'cancelled'
/** A told act taken out of a line-up: its placement stays, its core item gone, until it is told. */
const TAKEN_OUT = 'taken-out'
const TOLD_LIMIT = 64 // not-policy: the column's bound

interface Slot { performanceId: string, entryId: string, spaceId: string, startsAt: number, endsAt: number, state: string, told: string | null, host: string | null, order: number | null }
export interface NoticeLine { now: string | null, was: string | null, out?: true }
export interface DueNotice { entryId: string, title: string, kind: NoticeKind, lines: NoticeLine[], recipients: { accountId: string, name: string | null }[], changedAt: number, slots: Slot[] }

const factsOf = (s: Pick<Slot, 'spaceId' | 'startsAt' | 'endsAt' | 'order'>) => {
  const facts = `${s.spaceId}|${s.startsAt}|${s.endsAt}${s.order === null ? '' : `|${s.order}`}`
  return facts.length <= TOLD_LIMIT ? facts : shortHash(facts)
}
const owed = (s: Slot) => s.state === 'scheduled' ? s.told !== factsOf(s) : s.told !== null && s.told !== TOLD_CANCELLED

/** The told slots of a plan's entries, and the ones owed a word: scheduled and changed, or cancelled once told. */
async function slotsOf(planId: string): Promise<(Slot & { changedAt: number })[]> {
  return all(`SELECT pl.performance_id AS performanceId, pl.entry_id AS entryId, cp.space_id AS spaceId, cp.starts_at AS startsAt, cp.ends_at AS endsAt,
      CASE WHEN pl.line_up_item_id IS NOT NULL AND l.id IS NULL THEN '${TAKEN_OUT}' ELSE cp.state END AS state,
      pl.told_fingerprint AS told, pl.updated_at AS changedAt, CASE WHEN pl.line_up_item_id IS NULL THEN NULL ELSE hp.title END AS host, l.sort + 1 AS "order"
    FROM programme_planning_placements pl JOIN core_performances cp ON cp.id = pl.performance_id JOIN programme_planning_entries e ON e.id = pl.entry_id
      JOIN core_productions hp ON hp.id = cp.production_id LEFT JOIN core_performance_line_ups l ON l.id = pl.line_up_item_id
    WHERE e.plan_id = ? AND e.state = 'accepted' AND (cp.state = 'scheduled' OR (cp.state = 'cancelled' AND pl.told_fingerprint IS NOT NULL))
    ORDER BY cp.starts_at, pl.performance_id`, planId)
}

type PlaceWords = (spaceId: string, startsAt: number, endsAt: number, lineUp?: { host: string, order: number }) => string

async function placeWords(): Promise<PlaceWords> {
  const zone = await theatreTimeZone()
  const locale = (await useSetting('core.locale.language') as string | null) ?? 'en-GB'
  const day = new Intl.DateTimeFormat(locale, { dateStyle: 'full', timeStyle: 'short', timeZone: zone })
  const time = new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone: zone })
  const places = new Map((await all<{ id: string, space: string, venue: string }>('SELECT s.id, s.name AS space, v.name AS venue FROM core_spaces s JOIN core_venues v ON v.id = s.venue_id')).map(p => [p.id, p]))
  return (spaceId, startsAt, endsAt, lineUp) => {
    const p = places.get(spaceId)
    const slot = say('programme-planning.notice.slot', { starts: day.format(startsAt), ends: time.format(endsAt), space: p?.space ?? '', venue: p?.venue ?? '' })
    return lineUp ? say('programme-planning.notice.line-up', { order: lineUp.order, host: lineUp.host, slot }) : slot
  }
}

async function linesFor(slots: Slot[], opening: boolean): Promise<NoticeLine[]> {
  const words = await placeWords()
  const inLineUp = (host: string | null, order: number | null) => host && order ? { host, order } : undefined
  const was = (s: Slot) => {
    const [spaceId, startsAt, endsAt, order] = (s.told ?? '').split('|')
    return spaceId && startsAt && endsAt ? words(spaceId, Number(startsAt), Number(endsAt), inLineUp(s.host, order ? Number(order) : null)) : null
  }
  const shown = opening ? slots.filter(s => s.state === 'scheduled') : slots.filter(owed)
  return shown.map(s => ({ now: s.state === 'scheduled' ? words(s.spaceId, s.startsAt, s.endsAt, inLineUp(s.host, s.order)) : null, was: opening ? null : was(s), ...(s.state === TAKEN_OUT ? { out: true as const } : {}) }))
}

/** N2 as far as it is built: the applicant and the entry's contacts still told, each once, while their account stands. */
async function recipientsOf(entryId: string): Promise<{ accountId: string, name: string | null }[]> {
  return all<{ accountId: string, name: string | null }>(`SELECT a.id AS accountId, a.name FROM core_accounts a
    WHERE a.anonymised_at IS NULL AND a.id IN (SELECT applicant_account_id FROM programme_planning_entries WHERE id = ?1
      UNION SELECT ep.account_id FROM programme_planning_entry_people ep WHERE ep.entry_id = ?1 AND ep.role = 'contact' AND ep.told = 1 AND ${inUse('ep')})
    ORDER BY lower(a.name), a.id`, entryId)
}

/** U2: how many people the given accepted entries' notices reach, each person once, as recipientsOf counts them. */
export async function peopleToTell(entryIds: string[]): Promise<number> {
  if (!entryIds.length) return 0
  const row = await first<{ n: number }>(`SELECT count(*) AS n FROM core_accounts a WHERE a.anonymised_at IS NULL AND a.id IN (
      SELECT e.applicant_account_id FROM programme_planning_entries e WHERE e.state = 'accepted' AND e.id IN (SELECT value FROM json_each(?1))
      UNION SELECT ep.account_id FROM programme_planning_entry_people ep JOIN programme_planning_entries e ON e.id = ep.entry_id
        WHERE e.state = 'accepted' AND ep.entry_id IN (SELECT value FROM json_each(?1)) AND ep.role = 'contact' AND ep.told = 1 AND ${inUse('ep')})`, JSON.stringify(entryIds))
  return row?.n ?? 0
}

/** N1, N3: every accepted entry of the plan owed a notice, with what it would say. */
export async function dueNotices(planId: string): Promise<DueNotice[]> {
  const slots = await slotsOf(planId)
  const owing = [...new Set(slots.filter(owed).map(s => s.entryId))]
  const out: DueNotice[] = []
  for (const entryId of owing) {
    const own = slots.filter(s => s.entryId === entryId)
    const opening = own.every(s => s.told === null)
    const kind: NoticeKind = opening ? 'slots' : own.every(s => s.state !== 'scheduled') ? 'cancelled' : 'changed'
    const title = (await first<{ title: string }>('SELECT coalesce(p.title, e.title) AS title FROM programme_planning_entries e LEFT JOIN core_productions p ON p.id = e.production_id WHERE e.id = ?', entryId))!.title
    out.push({ entryId, title, kind, lines: await linesFor(own, opening), recipients: await recipientsOf(entryId), changedAt: Math.max(...own.map(s => s.changedAt)), slots: own })
  }
  return out
}

/** N6: one entry told, its notice row and each placement's told facts written with the message. Nobody to tell leaves it owed. */
export async function sendNotice(unit: UnitView, notice: DueNotice, sentBy: string | null): Promise<boolean> {
  if (!notice.recipients.length) return false
  const at = nowMs()
  const told = notice.slots.filter(owed)
  for (const s of told) {
    unit.add({ sql: 'UPDATE programme_planning_placements SET told_fingerprint = ?, updated_at = ? WHERE performance_id = ? AND entry_id = ? AND told_fingerprint IS ?', params: [s.state === 'scheduled' ? factsOf(s) : TOLD_CANCELLED, at, s.performanceId, s.entryId, s.told] })
      .expect(1, { code: 'programme-planning.notice.sent', reason: 'This act has just been told.' })
    if (s.state === TAKEN_OUT) unit.add({ sql: 'DELETE FROM programme_planning_placements WHERE performance_id = ? AND entry_id = ?', params: [s.performanceId, s.entryId] })
  }
  const fingerprint = shortHash(notice.slots.map(s => s.state === 'scheduled' ? factsOf(s) : TOLD_CANCELLED).join(','))
  unit.add({ sql: 'INSERT INTO programme_planning_notices (id, entry_id, kind, recipients, fingerprint, sent_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', params: [newId('ppnt'), notice.entryId, notice.kind, notice.recipients.length, fingerprint, sentBy, at] })
  const slots = notice.lines.map(l => l.now && l.was ? say('programme-planning.notice.moved', { now: l.now, was: l.was }) : l.now ? `- ${l.now}` : say(l.out ? 'programme-planning.notice.taken-out-line' : 'programme-planning.notice.cancelled-line', { was: l.was ?? '' })).join('\n')
  await notify(unit, notice.kind === 'slots' ? 'programme-planning.slots' : 'programme-planning.slots-changed', {
    to: notice.recipients.map(r => r.accountId),
    variables: { title: notice.title, slots },
    subject: ['programme-planning.entry', notice.entryId],
    dedupeKey: `slots:${notice.entryId}:${fingerprint}`,
  })
  unit.audit({ action: 'update', record: ['programme-planning.entry', notice.entryId], detail: { told: notice.kind, recipients: notice.recipients.length, slots: told.length } })
  unit.announce('programme-planning.slots.told', { entryId: notice.entryId, kind: notice.kind }, { record: ['programme-planning.entry', notice.entryId] })
  return true
}

/** N4: the entries whose last change is older than the gathering time, sent; the soonest still gathering, in seconds. */
export async function sendGathered(unit: UnitView, planId: string, gatherSeconds: number): Promise<number | null> {
  const gather = gatherSeconds * 1000 // not-policy: seconds to milliseconds
  const now = nowMs()
  let wait: number | null = null
  for (const notice of await dueNotices(planId)) {
    const ready = notice.changedAt + gather
    if (ready <= now) await sendNotice(unit, notice, null)
    else wait = Math.min(wait ?? Number.POSITIVE_INFINITY, Math.ceil((ready - now) / 1000)) // not-policy: milliseconds to seconds
  }
  return wait
}
