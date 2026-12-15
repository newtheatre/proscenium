// A claim's money (FR-27, rules M2, M3, M5): recording the submission marks its gifts claimed and posts
// the Gift Aid each fund is owed; recording HMRC's payment receives it through Payments and posts any
// difference with its reason. Never by the person who made the claim ready, unless they are an Owner.
import { z } from 'zod'
import { all, nowMs, ownRecordExempt, refuse, today, type Actor, type UnitView } from '#kit'
import { postEntries, type EntryInput } from '#modules/finance'
import { recordReceived, type OwnerEntry, type Part } from '#modules/payments'
import { apportion } from './claim-lines'
import { requireClaim, requireSmallUnchanged, STALE, type Claim } from './claims'
import { submitSmallDonations } from './small-donations'

export const submitFields = z.object({
  hmrcReference: z.string().trim().min(1).max(40), // not-policy: a submission reference's length
  submittedOn: z.iso.date(),
}).strict()

export const paidFields = z.object({
  paidMinor: z.number().int().min(1),
  paidOn: z.iso.date(),
  providerAccountId: z.string().min(1),
  reference: z.string().trim().min(1).max(80), // not-policy: a bank reference's length
  reason: z.string().trim().max(500).optional(), // not-policy: the column's bound
}).strict()

const RECEIVABLE = { key: 'fundraising.gift-aid-receivable' }
const giftAidAccount = (fundId: string) => ({ key: 'fundraising.gift-aid', scope: fundId })
const MOVED = { code: 'fundraising.claim.state', reason: 'The claim has moved on since the page was opened.' }

async function secondPerson(actor: Actor, claim: Claim): Promise<void> {
  if (claim.readyBy && claim.readyBy === actor.accountId && !await ownRecordExempt(actor))
    refuse('fundraising.claim.same-person', 'Someone other than the person who made the claim ready must record it.', { status: 403 }) // not-policy: HTTP status
}

async function notAfterToday(day: string, field: string): Promise<void> {
  if (day > await today()) refuse('fundraising.claim.future-day', 'That day has not happened yet.', { status: 422, fields: { [field]: 'fundraising.claim.future-day' } }) // not-policy: HTTP status
}

// M2, M5: each fund's share is the tax on its own gifts, carried to the production a gift was for.
const taxByFund = (claimId: string) => all<{ fundId: string, productionId: string | null, taxMinor: number }>(
  `SELECT d.fund_id AS fundId, d.production_id AS productionId, sum(l.tax_minor) AS taxMinor FROM fundraising_claim_lines l JOIN fundraising_donations d ON d.id = l.donation_id
    WHERE l.claim_id = ? GROUP BY d.fund_id, d.production_id ORDER BY d.fund_id, d.production_id`, claimId)

const linesOf = (kind: 'claim' | 'adjustment') => `SELECT donation_id FROM fundraising_claim_lines WHERE claim_id = ? AND kind = '${kind}'`

/** The claim was uploaded to Charities Online: its gifts are claimed, adjusted ones adjusted, and the Gift Aid is owed. */
export async function submitClaim(unit: UnitView, actor: Actor, id: string, input: z.infer<typeof submitFields>): Promise<void> {
  const claim = await requireClaim(id, ['ready'])
  await secondPerson(actor, claim)
  await notAfterToday(input.submittedOn, 'submittedOn')
  await requireSmallUnchanged(claim)
  const at = nowMs()
  unit.add({
    sql: `UPDATE fundraising_claims SET state = 'submitted', hmrc_reference = ?, submitted_on = ?, submitted_by = ?, updated_at = ? WHERE id = ? AND state = 'ready' AND NOT EXISTS (${STALE})`,
    params: [input.hmrcReference, input.submittedOn, actor.accountId, at, id],
  }).expect(1, { code: 'fundraising.claim.stale', reason: 'Some gifts have changed since the claim was made ready.', remedy: 'Reopen the claim and refresh it.' })
  const counts = await all<{ kind: string, n: number }>('SELECT kind, count(*) AS n FROM fundraising_claim_lines WHERE claim_id = ? GROUP BY kind', id)
  const count = (kind: string) => counts.find(c => c.kind === kind)?.n ?? 0
  unit.add({ sql: `UPDATE fundraising_donations SET gift_aid = 'claimed', updated_at = ? WHERE id IN (${linesOf('claim')}) AND gift_aid = 'eligible'`, params: [at, id] }).expect(count('claim'), MOVED)
  unit.add({ sql: `UPDATE fundraising_donations SET gift_aid = 'adjusted', updated_at = ? WHERE id IN (${linesOf('adjustment')}) AND gift_aid IN ('claimed', 'adjusted')`, params: [at, id] }).expect(count('adjustment'), MOVED)
  const entries: EntryInput[] = (await taxByFund(id)).filter(f => f.taxMinor !== 0).map(f => ({ account: giftAidAccount(f.fundId), amountMinor: -f.taxMinor, productionId: f.productionId }))
  entries.push({ account: RECEIVABLE, amountMinor: claim.claimedMinor })
  await postEntries(unit, { key: `fundraising:claim:${id}:submitted`, source: { module: 'fundraising', type: 'claim', id }, kind: 'recognition', entries })
  await submitSmallDonations(unit, claim, claim.smallDonations)
  unit.audit({ action: 'state', ability: 'fundraising.claim.submit', record: ['fundraising.claim', id], detail: { to: 'submitted', claimedMinor: claim.claimedMinor, topupMinor: claim.smallDonations.topupMinor } })
}

/** HMRC paid: the bank side through Payments, and a shortfall or excess between the receivable and each fund's Gift Aid. */
export async function recordClaimPaid(unit: UnitView, actor: Actor, id: string, input: z.infer<typeof paidFields>): Promise<void> {
  const claim = await requireClaim(id, ['submitted'])
  await secondPerson(actor, claim)
  await notAfterToday(input.paidOn, 'paidOn')
  const difference = claim.claimedMinor + claim.smallDonations.topupMinor - input.paidMinor
  if (difference && !input.reason) refuse('fundraising.claim.reason-needed', 'Say why HMRC paid a different amount.', { status: 422, fields: { reason: 'fundraising.claim.reason-needed' } }) // not-policy: HTTP status
  unit.add({
    sql: "UPDATE fundraising_claims SET state = 'paid', paid_on = ?, paid_minor = ?, note = coalesce(?, note), updated_at = ? WHERE id = ? AND state = 'submitted'",
    params: [input.paidOn, input.paidMinor, input.reason || null, nowMs(), id],
  }).expect(1, MOVED)
  await recordReceived(unit, { owner: { module: 'fundraising', record: id }, amountMinor: input.paidMinor, providerAccountId: input.providerAccountId, receivedOn: input.paidOn, reference: input.reference, by: actor.accountId! })
  if (difference) await postDifference(unit, id, difference)
  unit.audit({ action: 'state', ability: 'fundraising.claim.submit', record: ['fundraising.claim', id], detail: { to: 'paid', paidMinor: input.paidMinor, differenceMinor: difference } })
}

// M3: a shortfall comes off each fund's Gift Aid by its share of the claim; an excess adds to it.
async function postDifference(unit: UnitView, id: string, differenceMinor: number): Promise<void> {
  const shares = (await taxByFund(id)).filter(f => f.taxMinor > 0)
  const parts = apportion(differenceMinor, shares.map(f => ({ key: `${f.fundId}\u0000${f.productionId ?? ''}`, weight: f.taxMinor })))
  const entries: EntryInput[] = parts.map((p) => {
    const [fundId, productionId] = p.key.split('\u0000')
    return { account: giftAidAccount(fundId!), amountMinor: p.amountMinor, productionId: productionId || null }
  })
  entries.push({ account: RECEIVABLE, amountMinor: -differenceMinor })
  await postEntries(unit, { key: `fundraising:claim:${id}:difference`, source: { module: 'fundraising', type: 'claim', id }, kind: 'recognition', entries })
}

/** Payments' settle for HMRC's payment of a claim: it clears what HMRC owed. */
export async function claimSettled(_unit: UnitView, part: Part): Promise<OwnerEntry[]> {
  await requireClaim(part.record, ['submitted'])
  return [{ account: RECEIVABLE, amountMinor: -part.amountMinor }]
}

export const isClaim = (record: string) => record.startsWith('gcl_')
