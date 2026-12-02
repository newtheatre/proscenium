// E2: a declaration that covered a claimed gift is kept for HMRC until the Gift Aid retention has
// passed after the accounting year of the last such gift; one that never did is anonymised at erasure.
import { first, nowMs, today, useSetting, type UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { financeYearOf } from '#modules/finance'
import { discardScans } from './declaration-scans'

const ANONYMISE = ['contact_email', 'title', 'first_name', 'last_name', 'house', 'postcode', 'address'].map(c => `${c} = NULL`).join(', ')
const CLAIMED = "EXISTS (SELECT 1 FROM fundraising_donations g WHERE g.declaration_id = d.id AND g.gift_aid IN ('claimed', 'adjusted'))"
// The person's declarations: by account, or by address where a declaration has no account.
const MINE = `(d.account_id IN (${accountScopeSql('?1')}) OR (d.account_id IS NULL AND d.contact_email IN (SELECT value FROM json_each(?2))))`
const UNCLAIMED = `SELECT d.id FROM fundraising_declarations d WHERE ${MINE} AND NOT ${CLAIMED}`

/** In the erasure: ends the person's declarations, keeps those HMRC may check and anonymises the rest. */
export async function eraseDeclarations(unit: UnitView, subject: { accountId?: string, emails: string[] }): Promise<void> {
  const params = [subject.accountId ?? null, JSON.stringify(subject.emails)]
  // A gift no claim has taken can no longer be claimed once its declaration is anonymised.
  unit.add({ sql: `UPDATE fundraising_donations SET gift_aid = 'ineligible', gift_aid_reason = 'no-declaration', declaration_id = NULL, gift_aid_link_hash = NULL WHERE gift_aid = 'eligible' AND declaration_id IN (${UNCLAIMED})`, params })
  unit.add({ sql: `INSERT OR IGNORE INTO fundraising_declaration_ends (declaration_id, ends_on, reason, created_at) SELECT d.id, ?3, 'donor-cancelled', ?4 FROM fundraising_declarations d WHERE ${MINE}`, params: [...params, await today(), nowMs()] })
  unit.add({ sql: `INSERT OR IGNORE INTO fundraising_declaration_erasures (declaration_id, created_at) SELECT d.id, ?3 FROM fundraising_declarations d WHERE ${MINE} AND ${CLAIMED}`, params: [...params, nowMs()] })
  unit.add({ sql: discardScans(UNCLAIMED, '?3'), params: [...params, nowMs()] })
  unit.add({ sql: `UPDATE fundraising_declarations SET ${ANONYMISE} WHERE id IN (${UNCLAIMED})`, params })
}

// The last day of the accounting year the declaration's last claimed gift was received in (finance.year.starts as ?1).
function claimedYearEnd(declarationId: string): string {
  const last = `(SELECT max(g.received_on) FROM fundraising_donations g WHERE g.declaration_id = ${declarationId} AND g.gift_aid IN ('claimed', 'adjusted'))`
  return `date((CAST(substr(${last}, 1, 4) AS INTEGER) + (substr(${last}, 6) >= ?1)) || '-' || ?1, '-1 day')`
}
const past = (day: string) => `date(${day}, '+' || ?2 || ' days') < ?3`
// Ruling 13: an ended declaration nobody erased, once the retention has passed after its last claimed gift's
// year, or after its ending where it covered none; never while a gift on it may still be claimed.
const ENDED = `SELECT n.declaration_id FROM fundraising_declaration_ends n JOIN fundraising_declarations d ON d.id = n.declaration_id
  WHERE n.ends_on <= ?3 AND ${past(`coalesce(${claimedYearEnd('n.declaration_id')}, n.ends_on)`)}
    AND coalesce(d.contact_email, d.title, d.first_name, d.last_name, d.house, d.postcode, d.address) IS NOT NULL
    AND NOT EXISTS (SELECT 1 FROM fundraising_donations g WHERE g.declaration_id = d.id AND g.gift_aid = 'eligible')`

/** Daily: anonymises each kept or ended declaration once the Gift Aid retention has passed. */
export async function sweepDeclarations(unit: UnitView): Promise<void> {
  const days = Math.floor(await useSetting('fundraising.retention.gift-aid') as number / 86400) // not-policy: seconds in a day
  const starts = (await financeYearOf(await today())).startsOn.slice(5) // not-policy: the month and day of an ISO date
  const kept = `SELECT e.declaration_id FROM fundraising_declaration_erasures e WHERE coalesce(${past(claimedYearEnd('e.declaration_id'))}, 1)`
  const due = `${kept} UNION ${ENDED}`
  const params = [starts, days, await today()]
  const count = (await first<{ n: number }>(`SELECT count(*) AS n FROM (${due})`, ...params))?.n ?? 0
  if (!count) return
  unit.add({ sql: discardScans(due, '?4'), params: [...params, nowMs()] })
  unit.add({ sql: `UPDATE fundraising_declarations SET ${ANONYMISE} WHERE id IN (${due})`, params })
  unit.add({ sql: `DELETE FROM fundraising_declaration_erasures WHERE declaration_id IN (${due})`, params })
  unit.audit({ action: 'erase', detail: { giftAidDeclarations: count } })
}
