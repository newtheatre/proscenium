// Every hour (C-33): an email held for a daily or weekly digest goes once that digest's time in the
// theatre's zone has passed since it was held, rolled with the person's others into one message on
// its side. A topic since switched off drops what it held; one taken as it happens again sends it.
import { all, defineTask, nowMs, theatreTimeZone, useSetting, type UnitView } from '#kit'
import { latestSlot } from '#kit/jobs'
import type { Weekday } from '#kit/manifest'
import { wordsFor } from '../notifications/content'
import { declaredType, notify } from '../notifications/notify'
import { render } from '../notifications/render'
import { theatreName } from '../notifications/send'
import type { Digest } from '../notifications/preferences'

interface Held { id: string, account_id: string, side: 'audience' | 'members', type_key: string, locale: string, payload: string | null, created_at: number }
interface Group { accountId: string, side: Held['side'], deliveries: string[], items: string[], digestId?: string }

/** The most recent daily and weekly digest times, at or before `at`. */
async function slots(at: number): Promise<Record<Exclude<Digest, 'immediate'>, number>> {
  const zone = await theatreTimeZone()
  const time = await useSetting('core.notifications.digest-time') as string
  const day = await useSetting('core.notifications.digest-day') as Weekday
  return { daily: latestSlot({ dailyAt: time }, at, zone), weekly: latestSlot({ weeklyOn: { day, at: time } }, at, zone) }
}

/** Splits the held deliveries into those due now, by the person's present choice, and those whose topic is now off. */
async function sortHeld(held: Held[], at: number): Promise<{ due: Held[], off: Held[] }> {
  const prefs = await all<{ account_id: string, topic_key: string, enabled: number, digest: Digest }>(
    'SELECT account_id, topic_key, enabled, digest FROM core_notification_preferences WHERE channel = \'email\' AND account_id IN (SELECT value FROM json_each(?))', // exact-account: a preference is moved to the survivor by the merge handler
    JSON.stringify([...new Set(held.map(h => h.account_id))]),
  )
  const choice = new Map(prefs.map(p => [`${p.account_id}\u0000${p.topic_key}`, p]))
  const since = await slots(at)
  const due: Held[] = []
  const off: Held[] = []
  for (const h of held) {
    const pref = choice.get(`${h.account_id}\u0000${declaredType(h.type_key)?.type.topic ?? ''}`)
    if (pref && !pref.enabled) off.push(h)
    else if (!pref || pref.digest === 'immediate' || h.created_at < since[pref.digest]) due.push(h)
  }
  return { due, off }
}

/** The subject each held message would have had, which is what the digest lists. */
async function subjectOf(h: Held, theatre: string): Promise<string | null> {
  const found = declaredType(h.type_key)
  if (!found) return null
  const words = await wordsFor(found.type, found.module, { payload: JSON.parse(h.payload ?? '{}') as Record<string, string>, accountId: h.account_id, locale: h.locale })
  return words ? render(words.wording, { values: words.values, kinds: words.kinds, accent: '#000000', theatre }).subject : null
}

async function groupsOf(due: Held[]): Promise<Group[]> {
  const theatre = await theatreName('The theatre')
  const groups = new Map<string, Group>()
  for (const h of due) {
    const key = `${h.account_id}\u0000${h.side}`
    const group = groups.get(key) ?? { accountId: h.account_id, side: h.side, deliveries: [], items: [] }
    groups.set(key, group)
    group.deliveries.push(h.id)
    const subject = await subjectOf(h, theatre)
    if (subject) group.items.push(subject)
  }
  return [...groups.values()]
}

/** One digest notification for each person on each side, written set-wise, then each held delivery marked as carried in it. */
async function sendGroups(unit: UnitView, groups: Group[], at: number): Promise<void> {
  for (const side of ['members', 'audience'] as const) {
    const these = groups.filter(g => g.side === side && g.items.length)
    if (!these.length) continue
    const ids = await notify(unit, `core.digest.${side}`, { to: these.map(g => ({ accountId: g.accountId, variables: { items: JSON.stringify(g.items) } })) })
    these.forEach((g, i) => { g.digestId = ids[i] })
  }
  const rolled = groups.filter(g => g.digestId).flatMap(g => g.deliveries.map(id => [id, g.digestId]))
  if (rolled.length) {
    unit.add({
      sql: `UPDATE core_notification_deliveries SET state = 'sent', sent_at = ?1,
        rolled_into_id = (SELECT json_extract(value, '$[1]') FROM json_each(?2) WHERE json_extract(value, '$[0]') = core_notification_deliveries.id)
        WHERE state = 'held' AND id IN (SELECT json_extract(value, '$[0]') FROM json_each(?2))`,
      params: [at, JSON.stringify(rolled)],
    }).expect(rolled.length)
  }
  // Every message a person held is about something that has since gone: nothing to send them.
  markHeld(unit, groups.filter(g => !g.digestId).flatMap(g => g.deliveries), 'skipped', 'gone')
}

/** Ends held deliveries in one statement, guarded so a run that raced another changes nothing. */
function markHeld(unit: UnitView, ids: string[], state: 'skipped' | 'suppressed', reason: string): void {
  if (!ids.length) return
  unit.add({ sql: 'UPDATE core_notification_deliveries SET state = ?, reason = ? WHERE state = \'held\' AND id IN (SELECT value FROM json_each(?))', params: [state, reason, JSON.stringify(ids)] })
    .expect(ids.length)
}

export default defineTask(async (unit) => {
  const at = nowMs()
  const limit = await useSetting('core.units.set-rows-limit') as number
  const held = await all<Held>(`SELECT d.id, n.account_id, n.side, n.type_key, n.locale, n.payload, d.created_at
    FROM core_notification_deliveries d JOIN core_notifications n ON n.id = d.notification_id
    WHERE d.channel = 'email' AND d.state = 'held' AND n.account_id IS NOT NULL ORDER BY d.created_at LIMIT ?`, limit)
  if (!held.length) return
  const { due, off } = await sortHeld(held, at)
  markHeld(unit, off.map(h => h.id), 'suppressed', 'preference')
  if (due.length) await sendGroups(unit, await groupsOf(due), at)
})
