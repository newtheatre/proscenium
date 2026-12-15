// Part 3 by task, daily: agreed sponsorships start, active ones end and unrenewed ones lapse on their
// dates; S2 tells whoever looks after one, once, that its term is ending.
import { all, dayInLanguage, first, nowMs, retentionSeconds, today, useSetting, type RecordRef, type UnitView } from '#kit'
import { holdersOf, notify } from '#modules/core'
import { sponsorships } from './db/schema'

const DAYS = (seconds: number) => Math.floor(seconds / 86400) // not-policy: seconds in a day
const RENEWED = "EXISTS (SELECT 1 FROM fundraising_sponsorships r WHERE r.renewal_of_id = s.id AND r.state <> 'withdrawn')"
// The lapse rule waits on a renewal that was agreed, not one only proposed.
const RENEWAL_AGREED = "EXISTS (SELECT 1 FROM fundraising_sponsorships r WHERE r.renewal_of_id = s.id AND r.state IN ('agreed', 'active', 'ended'))"

type Move = { id: string, companyId: string | null }

// A term changed since it was read (withdrawn, edited) refuses the run, which tries again tomorrow.
const MOVED = { code: 'fundraising.sponsorship.moved', reason: 'A sponsorship changed while its term was being moved.' }

function move(unit: UnitView, rows: Move[], [from, to]: [string, string], at: number): void {
  if (!rows.length) return
  unit.add({ sql: 'UPDATE fundraising_sponsorships SET state = ?1, updated_at = ?2 WHERE id IN (SELECT value FROM json_each(?3)) AND state = ?4', params: [to, at, JSON.stringify(rows.map(s => s.id)), from] })
    .expect(rows.length, MOVED)
  unit.audit(rows.map(s => ({ action: 'state' as const, record: ['fundraising.sponsorship', s.id] as [string, string], detail: { from, to } })))
  if (to === 'ended') for (const s of rows) unit.announce('fundraising.sponsorship.ended', { sponsorshipId: s.id, companyId: s.companyId }, { record: ['fundraising.sponsorship', s.id] })
}

export async function moveSponsorshipTerms(unit: UnitView): Promise<void> {
  const day = await today()
  const lapse = DAYS(await useSetting('fundraising.sponsorship.lapse-after') as number)
  const at = nowMs()
  const pick = (where: string, ...params: unknown[]) => all<Move>(`SELECT id, company_id AS companyId FROM fundraising_sponsorships s WHERE ${where}`, ...params)
  // A term already over when it is agreed starts and ends in the same run.
  const starting = await pick("state = 'agreed' AND starts_on <= ?", day)
  const ending = await pick("(state = 'active' OR (state = 'agreed' AND starts_on <= ?1)) AND ends_on < ?1", day)
  move(unit, starting, ['agreed', 'active'], at)
  move(unit, ending, ['active', 'ended'], at)
  move(unit, await pick(`state = 'ended' AND date(ends_on, '+' || ?2 || ' days') < ?1 AND NOT ${RENEWAL_AGREED}`, day, lapse), ['ended', 'lapsed'], at)
  await remindRenewals(unit, day)
}

async function remindRenewals(unit: UnitView, day: string): Promise<void> {
  const notice = DAYS(await useSetting('fundraising.sponsorship.renewal-notice') as number)
  const due = await all<{ id: string, sponsorName: string, endsOn: string, lookedAfterBy: string | null }>(
    `SELECT s.id, s.sponsor_name AS sponsorName, s.ends_on AS endsOn, s.looked_after_by AS lookedAfterBy FROM fundraising_sponsorships s
      WHERE s.state = 'active' AND date(s.ends_on, '-' || ?2 || ' days') <= ?1 AND NOT ${RENEWED}`, day, notice)
  if (!due.length) return
  const managers = await holdersOf('fundraising.sponsorship.manage')
  const to = (await Promise.all(due.map(async (s) => {
    const variables = { sponsor: s.sponsorName, date: await dayInLanguage(s.endsOn) }
    return (s.lookedAfterBy ? [s.lookedAfterBy] : managers).map(accountId => ({ accountId, variables, dedupeKey: `renewal:${s.id}`, subject: ['fundraising.sponsorship', s.id] as RecordRef }))
  }))).flat()
  if (to.length) await notify(unit, 'fundraising.sponsorship-renewal-due', { to })
}

/** The contact on a finished sponsorship is anonymised once the retention has passed since its term ended. */
export async function sweepSponsorships(unit: UnitView): Promise<void> {
  const days = DAYS(await retentionSeconds(sponsorships) ?? 0)
  const due = `state IN ('ended', 'lapsed', 'withdrawn') AND date(ends_on, '+' || ?1 || ' days') < ?2
    AND (contact_name IS NOT NULL OR contact_email IS NOT NULL OR note IS NOT NULL)`
  const params = [days, await today()]
  const count = (await first<{ n: number }>(`SELECT count(*) AS n FROM fundraising_sponsorships WHERE ${due}`, ...params))?.n ?? 0
  if (!count) return
  unit.add({ sql: `UPDATE fundraising_sponsorships SET contact_name = NULL, contact_email = NULL, note = NULL, updated_at = ?3 WHERE ${due}`, params: [...params, nowMs()] })
  unit.audit({ action: 'erase', detail: { sponsorshipContacts: count } })
}
