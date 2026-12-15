// One private feed per person (C-70, CF1, CF2, CF5, CF6). The token is a keyed hash of the account and
// a generation, worked out again to show the address; only the token's own hash is stored.
import { first, linkTokens, log, nowMs, siteUrl, usePoint, wordsFrom, type UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { siteMarker, type CalendarFeed } from '#modules/core'
import catalogue from '../i18n/en-GB.json'
import { icsFile, type IcsEvent } from './ics'

const say = wordsFrom(catalogue)
const DAY = 24 * 60 * 60_000 // not-policy: a day in milliseconds
const BACK = 30 * DAY // not-policy: the point's contract asks contributors for 30 days back
const AHEAD = 366 * DAY // not-policy: and twelve months ahead

// The seed is Front of house's, which made the first feeds, so carried-over addresses still open (CF5).
const tokenOf = (accountId: string, generation: number) => linkTokens.hash(`front-of-house.feed:${accountId}:${generation}`)

const addressOf = async (accountId: string, generation: number) => siteUrl(`/calendar/${await tokenOf(accountId, generation)}.ics`)

// After a merge both accounts may hold an address; the survivor's is the one shown.
const held = (accountId: string) => first<{ account_id: string, generation: number, fetched_at: number | null }>(`SELECT account_id, generation, fetched_at FROM calendar_feed_tokens WHERE account_id IN (${accountScopeSql('?1')})
  ORDER BY account_id = (SELECT coalesce(merged_into_id, id) FROM core_accounts WHERE id = ?1) DESC, created_at DESC LIMIT 1`, accountId)

async function write(unit: UnitView, accountId: string, generation: number): Promise<string> {
  const hash = await linkTokens.hash(await tokenOf(accountId, generation))
  unit.add({
    sql: `INSERT INTO calendar_feed_tokens (account_id, token_hash, generation, created_at) VALUES (?, ?, ?, ?)
      ON CONFLICT (account_id) DO UPDATE SET token_hash = excluded.token_hash, generation = excluded.generation, created_at = excluded.created_at, fetched_at = NULL`,
    params: [accountId, hash, generation, nowMs()],
  })
  unit.audit({ action: generation > 1 ? 'update' : 'create', record: ['core.account', accountId], detail: { calendarFeed: generation } })
  // The marker is fixed the first time anyone has an address, so every UID carries it from the start.
  await siteMarker(unit)
  return addressOf(accountId, generation)
}

/** The person's feed address, made on first use. */
export async function feedAddress(unit: UnitView, accountId: string): Promise<string> {
  const existing = await held(accountId)
  return existing ? addressOf(existing.account_id, existing.generation) : write(unit, accountId, 1)
}

/** Whether a calendar has fetched the person's current address, so a page can fold its panel to a link. */
export const feedSubscribed = async (accountId: string): Promise<boolean> => (await held(accountId))?.fetched_at != null

/** A new address; the old one, and any a merged account brought, stop working at once. */
export async function resetFeed(unit: UnitView, accountId: string): Promise<string> {
  const existing = await held(accountId)
  const kept = existing?.account_id ?? accountId
  unit.add({ sql: `DELETE FROM calendar_feed_tokens WHERE account_id IN (${accountScopeSql('?1')}) AND account_id <> ?2`, params: [accountId, kept] }) // exact-account: every other row in the scope but the one kept
  return write(unit, kept, (existing?.generation ?? 0) + 1)
}

/** The account a presented token opens, or null for an unknown or reset one; the first fetch is noted. */
async function accountOfFeed(unit: UnitView, token: string): Promise<string | null> {
  const hash = await linkTokens.hash(token)
  const row = await first<{ account_id: string, fetched_at: number | null }>('SELECT account_id, fetched_at FROM calendar_feed_tokens WHERE token_hash = ?', hash)
  if (row?.fetched_at === null) {
    unit.add({ sql: 'UPDATE calendar_feed_tokens SET fetched_at = ? WHERE token_hash = ? AND fetched_at IS NULL', params: [nowMs(), hash] })
    unit.audit({ action: 'update', record: ['core.account', row.account_id], detail: { calendarFeedFetched: true } })
  }
  return row?.account_id ?? null
}

/** Everything the person is on, from every contributor that is on; one that fails adds nothing (CF6). */
export async function feedEvents(accountId: string, marker: string): Promise<IcsEvent[]> {
  const now = nowMs()
  const out: IcsEvent[] = []
  for (const c of await usePoint<CalendarFeed>('core.calendar-feed')) {
    try {
      for (const e of await c.value.events(accountId, now - BACK, now + AHEAD)) out.push({ ...e, uid: `${c.id}.${e.key}@${marker}` })
    }
    catch (error) {
      log.error('calendar-feed.contributor-failed', { contributor: c.id, error: error instanceof Error ? error.message : String(error) })
    }
  }
  return out.sort((a, b) => a.startsAt - b.startsAt || a.uid.localeCompare(b.uid))
}

/** The calendar file a token opens, or null when the token opens nothing. */
export async function feedFile(unit: UnitView, token: string): Promise<string | null> {
  const accountId = await accountOfFeed(unit, token)
  if (!accountId) return null
  return icsFile(say('calendar-feed.file.name'), await feedEvents(accountId, await siteMarker(unit)))
}
