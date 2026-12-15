// Preparing a Gift Aid claim (FR-25, rules C1 to C4): one claim at a time gathers eligible gifts up to a
// date, refreshed until it is made ready; ready fixes the rate and asks a second person to submit it.
// Cancelling frees its gifts. Submission and payment are in claim-money.ts.
import { z } from 'zod'
import { all, first, newId, nowMs, refuse, today, useSetting, type Actor, type UnitView } from '#kit'
import { financeYearOf } from '#modules/finance'
import { adjustments, gather, type ClaimLine, type Eligible, type Refunded } from './claim-lines'
import { pastDeadline } from './claim-deadline'
import { giftAidOn } from './gift-aid'
import { FIGURE_COLUMNS, figureValues, refuseIfChanged, smallDonationsFor, type SmallFigures } from './small-donations'

export interface Claim { id: string, number: number, state: 'draft' | 'ready' | 'submitted' | 'paid' | 'cancelled', upTo: string, ratePercent: number, lineCount: number, donationsMinor: number, claimedMinor: number, currency: string, readyBy: string | null, hmrcReference: string | null, submittedOn: string | null, paidOn: string | null, paidMinor: number | null, note: string | null, createdAt: number, smallDonations: SmallFigures }

const COLUMNS = `id, number, state, up_to AS upTo, rate_percent AS ratePercent, line_count AS lineCount, donations_minor AS donationsMinor, claimed_minor AS claimedMinor, currency,
  ready_by AS readyBy, hmrc_reference AS hmrcReference, submitted_on AS submittedOn, paid_on AS paidOn, paid_minor AS paidMinor, note, created_at AS createdAt,
  json_object('taxYear', sds_tax_year, 'eligibleMinor', sds_eligible_minor, 'buildings', json(sds_buildings), 'capMinor', sds_cap_minor, 'matchingMinor', sds_matching_minor,
    'earlierMinor', sds_earlier_minor, 'deductedMinor', sds_deducted_minor, 'totalMinor', sds_total_minor, 'topupMinor', sds_topup_minor) AS smallDonations`

export const startFields = z.object({ upTo: z.iso.date() }).strict()

type Stored = Omit<Claim, 'smallDonations'> & { smallDonations: string }
const parsed = (c: Stored): Claim => ({ ...c, smallDonations: JSON.parse(c.smallDonations) as SmallFigures })
export const getClaim = async (id: string) => {
  const c = await first<Stored>(`SELECT ${COLUMNS} FROM fundraising_claims WHERE id = ?`, id)
  return c ? parsed(c) : undefined
}
export const listClaims = async () => (await all<Stored>(`SELECT ${COLUMNS} FROM fundraising_claims ORDER BY number DESC`)).map(parsed)

export async function requireClaim(id: string, states?: readonly Claim['state'][]): Promise<Claim> {
  const claim = await getClaim(id)
  if (!claim) refuse('core.not-found', 'There is no claim with that reference.', { status: 404 }) // not-policy: HTTP status
  if (states && !states.includes(claim!.state)) refuse('fundraising.claim.state', 'The claim has moved on since the page was opened.', { status: 409, remedy: 'Reload the claim.' }) // not-policy: HTTP status
  return claim!
}

// A line no longer true of its gift: refunded, no longer eligible, or covered by another declaration.
export const STALE = `SELECT 1 FROM fundraising_claim_lines l JOIN fundraising_donations d ON d.id = l.donation_id WHERE l.claim_id = fundraising_claims.id AND (
  (l.kind = 'claim' AND (d.gift_aid <> 'eligible' OR d.state <> 'received' OR d.amount_minor - d.refunded_minor <> l.amount_minor OR d.declaration_id IS NOT l.declaration_id))
  OR (l.kind = 'adjustment' AND (d.gift_aid NOT IN ('claimed', 'adjusted') OR d.amount_minor - d.refunded_minor - (SELECT sum(o.amount_minor) FROM fundraising_claim_lines o
    JOIN fundraising_claims k ON k.id = o.claim_id AND k.state IN ('submitted', 'paid') WHERE o.donation_id = d.id) <> l.amount_minor)))`
const STALE_REFUSAL = { code: 'fundraising.claim.stale', reason: 'Some gifts have changed since the claim was gathered.', remedy: 'Refresh the claim, then check it again.' }

/** The accounting period of each day, asked of Finance once a day. */
async function periodsOf(days: readonly string[]): Promise<Map<string, string>> {
  const out = new Map<string, string>()
  for (const day of new Set(days)) out.set(day, (await financeYearOf(day)).endsOn)
  return out
}

async function eligibleUpTo(claimId: string, upTo: string): Promise<Eligible[]> {
  const gifts = await all<Omit<Eligible, 'period'>>(
    `SELECT d.id, d.received_on AS receivedOn, d.amount_minor - d.refunded_minor AS amountMinor, d.declaration_id AS declarationId FROM fundraising_donations d
      WHERE d.state = 'received' AND d.gift_aid = 'eligible' AND d.declaration_id IS NOT NULL AND d.received_on <= ? AND d.amount_minor > d.refunded_minor
        AND NOT EXISTS (SELECT 1 FROM fundraising_claim_lines l WHERE l.donation_id = d.id AND l.kind = 'claim' AND l.claim_id <> ?)
      ORDER BY d.received_on, d.id`, upTo, claimId)
  const periods = await periodsOf(gifts.map(g => g.receivedOn))
  const expired = new Set(await pastDeadline(gifts.map(g => g.receivedOn)))
  return gifts.filter(g => !expired.has(g.receivedOn)).map(g => ({ ...g, period: periods.get(g.receivedOn)! }))
}

// FR-28: claimed gifts now worth less than every submitted line for them (the claim and earlier
// adjustments) adds up to, so a gift refunded twice is adjusted twice. Money put back is not re-claimed.
const refundedSince = () => all<Refunded>(
  `SELECT d.id, d.amount_minor - d.refunded_minor AS nowMinor, s.amount AS claimedMinor, s.tax AS claimedTaxMinor, c.rate_percent AS ratePercent, l.declaration_id AS declarationId
    FROM fundraising_donations d JOIN fundraising_claim_lines l ON l.donation_id = d.id AND l.kind = 'claim' JOIN fundraising_claims c ON c.id = l.claim_id AND c.state IN ('submitted', 'paid')
    JOIN (SELECT x.donation_id, sum(x.amount_minor) AS amount, sum(x.tax_minor) AS tax FROM fundraising_claim_lines x JOIN fundraising_claims k ON k.id = x.claim_id AND k.state IN ('submitted', 'paid') GROUP BY x.donation_id) s ON s.donation_id = d.id
    WHERE d.gift_aid IN ('claimed', 'adjusted') AND d.amount_minor - d.refunded_minor < s.amount
    ORDER BY d.received_on, d.id`)

/** Gathers the claim's lines afresh at the current rate, writing them and its totals in the unit. */
async function fill(unit: UnitView, claimId: string, upTo: string): Promise<void> {
  const rate = await useSetting('fundraising.gift-aid.rate-percent') as number
  const gifts = await eligibleUpTo(claimId, upTo)
  const { lines, rows } = gather(gifts, rate, await useSetting('fundraising.gift-aid.aggregate') as boolean)
  const small = await smallDonationsFor(claimId, upTo, gifts, rate)
  const held = [...lines, ...adjustments(await refundedSince())]
  const sum = (key: 'amountMinor' | 'taxMinor') => held.reduce((s, l) => s + l[key], 0)
  const at = nowMs()
  unit.add({
    sql: `UPDATE fundraising_claims SET rate_percent = ?, line_count = ?, donations_minor = ?, claimed_minor = ?, ${FIGURE_COLUMNS.map(c => `${c} = ?`).join(', ')}, updated_at = ? WHERE id = ? AND state = 'draft'`,
    params: [rate, rows, sum('amountMinor'), sum('taxMinor'), ...figureValues(small), at, claimId],
  })
    .expect(1, { code: 'fundraising.claim.state', reason: 'The claim has moved on since the page was opened.' })
  unit.add({ sql: 'DELETE FROM fundraising_claim_lines WHERE claim_id = ?', params: [claimId] })
  if (held.length) unit.add({ sql: insertLines, params: [claimId, at, JSON.stringify(held.map(lineTuple))] })
}

const lineTuple = (l: ClaimLine) => [l.donationId, l.kind, l.amountMinor, l.taxMinor, l.aggregate, l.declarationId]
const insertLines = `INSERT INTO fundraising_claim_lines (claim_id, donation_id, kind, amount_minor, tax_minor, aggregate, declaration_id, created_at)
  SELECT ?1, json_extract(value, '$[0]'), json_extract(value, '$[1]'), json_extract(value, '$[2]'), json_extract(value, '$[3]'), json_extract(value, '$[4]'), json_extract(value, '$[5]'), ?2 FROM json_each(?3)`

/** C1: starts the one claim being prepared, gathering gifts received up to the date given. */
export async function startClaim(unit: UnitView, actor: Actor, upTo: string): Promise<{ claimId: string }> {
  if (!await giftAidOn()) refuse('fundraising.gift-aid.off', 'Gift Aid is not taken here.', { status: 409 }) // not-policy: HTTP status
  if (upTo > await today()) refuse('fundraising.claim.future', 'A claim cannot gather gifts not yet received.', { status: 422, fields: { upTo: 'fundraising.claim.future' } }) // not-policy: HTTP status
  const id = newId('gcl')
  const at = nowMs()
  unit.add({
    sql: `INSERT INTO fundraising_claims (id, number, state, up_to, rate_percent, currency, created_by, created_at, updated_at)
      SELECT ?, (SELECT coalesce(max(number), 0) + 1 FROM fundraising_claims), 'draft', ?, ?, ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM fundraising_claims WHERE state IN ('draft', 'ready'))`,
    params: [id, upTo, await useSetting('fundraising.gift-aid.rate-percent'), await useSetting('core.locale.currency'), actor.accountId, at, at],
  }).expect(1, { code: 'fundraising.claim.one-open', reason: 'Another claim is being prepared. Submit or cancel it first.' })
  await fill(unit, id, upTo)
  unit.audit({ action: 'create', record: ['fundraising.claim', id], detail: { upTo } })
  return { claimId: id }
}

export async function refreshClaim(unit: UnitView, id: string): Promise<void> {
  const claim = await requireClaim(id, ['draft'])
  await fill(unit, id, claim.upTo)
  unit.audit({ action: 'update', record: ['fundraising.claim', id], detail: { refreshed: true } })
}

/** SD6: refuses a claim whose small donations figure the gifts no longer give. */
export async function requireSmallUnchanged(claim: Claim): Promise<void> {
  const gifts = await all<{ receivedOn: string, amountMinor: number }>(
    "SELECT d.received_on AS receivedOn, l.amount_minor AS amountMinor FROM fundraising_claim_lines l JOIN fundraising_donations d ON d.id = l.donation_id WHERE l.claim_id = ? AND l.kind = 'claim'", claim.id)
  refuseIfChanged(claim.smallDonations, await smallDonationsFor(claim.id, claim.upTo, gifts, claim.ratePercent))
}

/** Ready: at least one gift, every line still true and the rate unchanged; the person is kept, as a second must submit it. */
export async function makeReady(unit: UnitView, actor: Actor, id: string): Promise<void> {
  const claim = await requireClaim(id, ['draft'])
  if (!await first("SELECT 1 FROM fundraising_claim_lines WHERE claim_id = ? AND kind = 'claim'", id)) refuse('fundraising.claim.empty', 'The claim has no gifts on it.', { status: 409 }) // not-policy: HTTP status
  await requireSmallUnchanged(claim)
  unit.add({
    sql: `UPDATE fundraising_claims SET state = 'ready', ready_by = ?, updated_at = ? WHERE id = ? AND state = 'draft' AND rate_percent = ? AND claimed_minor > 0 AND NOT EXISTS (${STALE})`,
    params: [actor.accountId, nowMs(), id, await useSetting('fundraising.gift-aid.rate-percent')],
  }).expect(1, STALE_REFUSAL)
  unit.audit({ action: 'state', record: ['fundraising.claim', id], detail: { to: 'ready', lines: claim.lineCount } })
}

export async function reopenClaim(unit: UnitView, id: string): Promise<void> {
  await requireClaim(id, ['ready'])
  unit.add({ sql: "UPDATE fundraising_claims SET state = 'draft', ready_by = NULL, updated_at = ? WHERE id = ? AND state = 'ready'", params: [nowMs(), id] })
    .expect(1, { code: 'fundraising.claim.state', reason: 'The claim has moved on since the page was opened.' })
  unit.audit({ action: 'state', record: ['fundraising.claim', id], detail: { to: 'draft' } })
}

/** Cancelling deletes the lines, which frees every gift on it for the next claim. */
export async function cancelClaim(unit: UnitView, id: string): Promise<void> {
  await requireClaim(id, ['draft', 'ready'])
  unit.add({ sql: "UPDATE fundraising_claims SET state = 'cancelled', updated_at = ? WHERE id = ? AND state IN ('draft', 'ready')", params: [nowMs(), id] })
    .expect(1, { code: 'fundraising.claim.state', reason: 'The claim has moved on since the page was opened.' })
  unit.add({ sql: 'DELETE FROM fundraising_claim_lines WHERE claim_id = ?', params: [id] })
  unit.audit({ action: 'state', record: ['fundraising.claim', id], detail: { to: 'cancelled' } })
}

/** C7: what waits for a claim, and why the rest cannot be claimed. */
export async function claimable(): Promise<{ eligible: { count: number, totalMinor: number }, ineligible: { reason: string, count: number }[] }> {
  const eligible = await first<{ count: number, totalMinor: number | null }>(
    `SELECT count(*) AS count, sum(d.amount_minor - d.refunded_minor) AS totalMinor FROM fundraising_donations d WHERE d.state = 'received' AND d.gift_aid = 'eligible'
      AND NOT EXISTS (SELECT 1 FROM fundraising_claim_lines l WHERE l.donation_id = d.id AND l.kind = 'claim')`)
  const ineligible = await all<{ reason: string, count: number }>("SELECT gift_aid_reason AS reason, count(*) AS count FROM fundraising_donations WHERE gift_aid = 'ineligible' AND state = 'received' GROUP BY gift_aid_reason ORDER BY count DESC")
  return { eligible: { count: eligible?.count ?? 0, totalMinor: eligible?.totalMinor ?? 0 }, ineligible }
}
