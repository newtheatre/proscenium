// Telling the people called (part 3, "Issuing and telling people"; rules S2, S4, N1 to N3). Each person
// hears only about their own calls; `told_version` is the version of the call a person was last told.
import { sql } from 'drizzle-orm'
import { all, first, nowMs, useDb, useSetting, type UnitView } from '#kit'
import { notify } from '#modules/core'
import { callWords, clockWords, type CallWords } from './words'

export interface Person { accountId: string, fromAt: number | null, untilAt: number | null }
interface CallText { words: CallWords, order: string }

const ids = (list: string[]) => JSON.stringify(list)

/** Each call's words and running order, for the messages about it. */
export async function callTexts(callIds: string[]): Promise<Map<string, CallText>> {
  const out = new Map<string, CallText>()
  for (const id of callIds) {
    const units = await all<{ at_local: string | null, label: string, name: string | null }>(
      'SELECT cu.at_local, u.label, u.name FROM rehearsals_call_units cu JOIN rehearsals_units u ON u.id = cu.unit_id WHERE cu.call_id = ? ORDER BY cu.sort', id)
    out.set(id, { words: await callWords(id), order: units.map(u => [u.at_local, u.label, u.name].filter(Boolean).join(' ')).join('; ') })
  }
  return out
}

/** "Tuesday 8 December, 19:00 to 22:00: Act 1 blocking, Studio. You are called from 19:30. Running order: 1.2." */
export async function lineFor(text: CallText, person: Person): Promise<string> {
  const from = person.fromAt === null ? '' : ` from ${await clockWords(person.fromAt)}`
  const until = person.untilAt === null ? '' : ` until ${await clockWords(person.untilAt)}`
  const own = from || until ? ` You are called${from}${until}.` : ''
  const where = text.words.room ? `, ${text.words.room}` : ''
  return `${text.words.when}: ${text.words.call}${where}.${own}${text.order ? ` Running order: ${text.order}.` : ''}`
}

const about = (callId: string, w: CallWords) => ({ production: w.production, call: w.call, when: w.when, slug: w.slug, callId })

/** The people called, each told about this call alone, and marked told at its version (S4, N2). */
async function tellAbout(unit: UnitView, type: 'rehearsals.call.yours' | 'rehearsals.call.changed', told: { callId: string, people: Person[], version: number }): Promise<void> {
  const { callId, people, version } = told
  if (!people.length) return
  const text = (await callTexts([callId])).get(callId)!
  const to = await Promise.all(people.map(async p => ({ accountId: p.accountId, variables: { yours: await lineFor(text, p) } })))
  await notify(unit, type, { to, variables: about(callId, text.words), dedupeKey: `${type}:${callId}:v${version}`, subject: ['rehearsals.call', callId] })
  const named = sql`account_id IN (SELECT value FROM json_each(${ids(people.map(p => p.accountId))}))` // exact-account: ids read from these rows
  // M1: a change shows as changed until it is seen again; a "cannot come" stands.
  const unseen = type === 'rehearsals.call.changed' ? sql`, response = CASE WHEN response = 'seen' THEN 'none' ELSE response END` : sql``
  const first = sql`first_told_version = CASE WHEN told_version < 0 THEN ${version} ELSE first_told_version END`
  unit.add(sql`UPDATE rehearsals_call_people SET ${first}, told_version = ${version}${unseen}, updated_at = ${nowMs()} WHERE call_id = ${callId} AND told_version < ${version} AND ${named}`)
}

async function peopleOf(callId: string, where = sql``): Promise<(Person & { toldVersion: number })[]> {
  const rows = await useDb().all<{ account_id: string, from_at: number | null, until_at: number | null, told_version: number }>(
    sql`SELECT account_id, from_at, until_at, told_version FROM rehearsals_call_people WHERE call_id = ${callId} ${where} ORDER BY account_id`)
  return rows.map(r => ({ accountId: r.account_id, fromAt: r.from_at, untilAt: r.until_at, toldVersion: r.told_version }))
}

/** S4: a call published on its own tells everyone called to it. */
export async function tellPublished(unit: UnitView, callId: string, version: number): Promise<void> {
  await tellAbout(unit, 'rehearsals.call.yours', { callId, people: await peopleOf(callId), version })
}

/** A cancelled call tells everyone called to it who had been told of it, with the manager's note. */
export async function tellCancelled(unit: UnitView, callId: string, note: string): Promise<void> {
  const people = await peopleOf(callId, sql`AND told_version >= 0`)
  if (!people.length) return
  const { words } = (await callTexts([callId])).get(callId)!
  await notify(unit, 'rehearsals.call.cancelled', { to: people.map(p => p.accountId), variables: { ...about(callId, words), note }, dedupeKey: `cancelled:${callId}`, subject: ['rehearsals.call', callId] })
}

export interface Change {
  callId: string
  startsAt: number
  oldVersion: number
  newVersion: number
  /** The time, place or running order changed, which everyone called hears about. */
  everyone: boolean
  /** People told just about their own part: added, or their own times changed. */
  affected: string[]
  /** People taken off who had been told, told now that they no longer are. */
  removedTold: string[]
}

/**
 * N2, N3: a published call's change. Those it does not affect are marked told at the new version;
 * the rest are told by rehearsals.tell-changes, at once within short notice, else gathered.
 */
export async function noteChange(unit: UnitView, change: Change): Promise<void> {
  if (!change.everyone) {
    const affected = sql`account_id NOT IN (SELECT value FROM json_each(${ids(change.affected)}))` // exact-account: ids read from these rows
    unit.add(sql`UPDATE rehearsals_call_people SET told_version = ${change.newVersion} WHERE call_id = ${change.callId} AND told_version = ${change.oldVersion} AND ${affected}`)
  }
  if (change.removedTold.length) {
    const { words } = (await callTexts([change.callId])).get(change.callId)!
    await notify(unit, 'rehearsals.call.uncalled', { to: change.removedTold, variables: about(change.callId, words), dedupeKey: `uncalled:${change.callId}:v${change.newVersion}`, subject: ['rehearsals.call', change.callId] })
  }
  if (!change.everyone && !change.affected.length) return
  const [shortNotice, coalesce] = await Promise.all([useSetting('rehearsals.changes.short-notice'), useSetting('rehearsals.changes.coalesce')]) as [number, number]
  const at = nowMs()
  const urgent = change.startsAt - at <= shortNotice * 1000 || coalesce <= 0 // not-policy: seconds to milliseconds
  unit.enqueue('rehearsals.tell-changes', { callId: change.callId }, urgent
    ? { dedupeKey: `${change.callId}:v${change.newVersion}` }
    : { delay: coalesce, dedupeKey: `${change.callId}:${Math.floor(at / (coalesce * 1000))}` }) // not-policy: seconds to milliseconds
}

/** The job: everyone not yet told the call's current version hears it, the newly called as a new call. */
export async function tellChanges(unit: UnitView, callId: string): Promise<void> {
  const call = await first<{ state: string, version: number }>('SELECT state, version FROM rehearsals_calls WHERE id = ?', callId)
  if (call?.state !== 'published') return
  const behind = await peopleOf(callId, sql`AND told_version < ${call.version}`)
  await tellAbout(unit, 'rehearsals.call.yours', { callId, people: behind.filter(p => p.toldVersion < 0), version: call.version })
  await tellAbout(unit, 'rehearsals.call.changed', { callId, people: behind.filter(p => p.toldVersion >= 0), version: call.version })
  if (behind.length) unit.audit({ action: 'update', record: ['rehearsals.call', callId], detail: { told: behind.length, version: call.version } })
}
