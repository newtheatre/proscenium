// Paying approved claims (BC-29 to BC-32). Payments records the money out; its disbursement handler,
// here, clears claims payable and raises what is paid, never past what was approved. A claim fully
// paid is marked paid and its claimant told; a reversed payment puts it back to approved.
import { z } from 'zod'
import { all, can, localDate, nowMs, refuse, useContext, type Actor, type UnitView } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { enabledModules } from '#kit/modules-store'
import { accountLabel } from '#modules/core'
import { accountCodes, postEntries, toCsv } from '#modules/finance'
import { getClaim, isClaimant, logEvent, type Claim } from './claims'
import { tellClaimant } from './claim-decisions'
import { closeIfSettled } from './award-claims'
import { awardCompanyName } from './awards'
import { major } from './money'
import { say } from './say'

interface Part { disbursementId: string, ownerRecord: string, amountMinor: number, currency: string }

const overpaid = { code: 'budgets.claim.overpaid', reason: 'That is more than is still owed on this claim, or the claim changed meanwhile. Open it again to see what is owed.' }

/** BC-30: a payment for one claim, by someone who may pay claims and is not its claimant (C1). */
export async function settlePart(unit: UnitView, part: Part) {
  const { actor } = useContext()
  if (!(await can(actor, 'budgets.claim.pay')).allowed) refuse('budgets.claim.not-payer', 'Only someone who pays claims records a payment of one.', { status: 403 })
  const claim = await getClaim(part.ownerRecord)
  if (!claim) refuse('core.not-found', 'There is no such claim.', { status: 404 })
  if (await isClaimant(claim!, actor)) refuse('budgets.claim.own', 'This is your own claim, so someone else records paying it.', { status: 403 })
  if (claim!.currency !== part.currency) refuse('budgets.claim.currency', 'This claim is in another currency.', { status: 422 })
  const at = nowMs()
  unit.add({
    sql: `UPDATE budgets_claims SET paid_minor = paid_minor + ?1, state = CASE WHEN paid_minor + ?1 >= approved_minor THEN 'paid' ELSE state END, version = version + 1, updated_at = ?2
          WHERE id = ?3 AND state = 'approved' AND paid_minor = ?4 AND paid_minor + ?1 <= approved_minor`, // not-policy: numbered parameters
    params: [part.amountMinor, at, claim!.id, claim!.paidMinor],
  }).expect(1, overpaid)
  logEvent(unit, claim!.id, { action: 'paid', by: actor.accountId ?? null, at, amountMinor: part.amountMinor, disbursementId: part.disbursementId })
  // The predicate on what was paid when read makes a payment made at the same time refuse, so `full` holds.
  const full = claim!.paidMinor + part.amountMinor >= (claim!.approvedMinor ?? 0)
  unit.audit({ action: full ? 'state' : 'update', record: ['budgets.claim', claim!.id], detail: full ? { from: 'approved', to: 'paid' } : { paidMinor: claim!.paidMinor + part.amountMinor } })
  if (full) await tellClaimant(unit, claim!, { decision: 'paid', amountMinor: claim!.approvedMinor ?? 0, note: say('budgets.told.note.paid') })
  if (full) await closeIfSettled(unit, claim!)
  return [{ account: { key: 'budgets.claims-payable' }, amountMinor: part.amountMinor }]
}

export const paidOutsideInput = z.object({
  claims: z.array(z.string().min(1)).min(1).max(50), // not-policy: one screen's choice
  paidOn: z.iso.date(),
  reference: z.string().trim().max(40).nullable().optional(), // not-policy: as long as a bank's reference field
})

/**
 * Ruling 8: while Payments is off, whoever pays claims marks approved claims paid outside the app, each
 * for what is still owed. Claims payable is cleared against Budgets' account for money paid elsewhere.
 */
export async function markPaidOutside(unit: UnitView, actor: Actor, input: z.infer<typeof paidOutsideInput>): Promise<void> {
  if ((await enabledModules()).has('payments'))
    refuse('budgets.claim.payments-on', 'Payments is on, so a claim is paid by recording the payment there.', { status: 409, remedy: 'Use Record payment instead.' })
  if (input.paidOn > await localDate(nowMs())) refuse('budgets.claim.paid-future', 'A payment is recorded once it has been made.', { status: 422, fields: { paidOn: 'budgets.claim.paid-future' } })
  const at = nowMs()
  for (const id of new Set(input.claims)) {
    const claim = await getClaim(id)
    if (!claim) refuse('core.not-found', 'There is no such claim.', { status: 404 })
    if (await isClaimant(claim!, actor)) refuse('budgets.claim.own', 'This is your own claim, so someone else records paying it.', { status: 403 })
    const owed = (claim!.approvedMinor ?? 0) - claim!.paidMinor
    if (claim!.state !== 'approved' || owed <= 0) refuse(overpaid.code, overpaid.reason, { status: 409 })
    unit.add({
      sql: "UPDATE budgets_claims SET paid_minor = approved_minor, state = 'paid', version = version + 1, updated_at = ? WHERE id = ? AND state = 'approved' AND paid_minor = ?",
      params: [at, claim!.id, claim!.paidMinor],
    }).expect(1, overpaid)
    await postEntries(unit, {
      key: `budgets:claim:${claim!.id}:paid-outside:${claim!.paidMinor}`,
      source: { module: 'budgets', type: 'budgets.claim', id: claim!.id },
      kind: 'transfer',
      purpose: 'disbursement',
      occurredAt: Date.parse(`${input.paidOn}T12:00:00Z`), // not-policy: noon UTC falls on that date in any zone
      currency: claim!.currency,
      entries: [{ account: { key: 'budgets.claims-payable' }, amountMinor: owed }, { account: { key: 'budgets.paid-outside' }, amountMinor: -owed }],
    })
    logEvent(unit, claim!.id, { action: 'paid', by: actor.accountId ?? null, at, amountMinor: owed, note: input.reference || null })
    unit.audit({ action: 'state', record: ['budgets.claim', claim!.id], detail: { from: 'approved', to: 'paid', outside: true } })
    await tellClaimant(unit, claim!, { decision: 'paid', amountMinor: claim!.approvedMinor ?? 0, note: say('budgets.told.note.paid-outside') })
    await closeIfSettled(unit, claim!)
  }
}

/** BC-31: a payment reversed (a bounced transfer) lowers what is paid; a paid claim is approved again. */
export async function reversePart(unit: UnitView, part: Part): Promise<void> {
  const { actor } = useContext()
  const at = nowMs()
  unit.add({
    sql: "UPDATE budgets_claims SET paid_minor = paid_minor - ?1, state = 'approved', version = version + 1, updated_at = ?2 WHERE id = ?3 AND state IN ('approved', 'paid') AND paid_minor >= ?1", // not-policy: numbered parameters
    params: [part.amountMinor, at, part.ownerRecord],
  }).expect(1, { code: 'budgets.claim.not-paid', reason: 'This claim does not show that payment.' })
  logEvent(unit, part.ownerRecord, { action: 'payment-reversed', by: actor.accountId ?? null, at, amountMinor: part.amountMinor, disbursementId: part.disbursementId })
  unit.audit({ action: 'state', record: ['budgets.claim', part.ownerRecord], detail: { reversedMinor: part.amountMinor } })
}

export interface ClaimToPay {
  id: string
  number: string | null
  title: string
  claimantId: string | null
  awardId: string | null
  claimant: string
  payRoute: string
  currency: string
  approvedMinor: number
  paidMinor: number
  owedMinor: number
  decidedAt: number | null
}

/** BC-29: approved claims with money still owed, not the payer's own, oldest decision first. */
export async function claimsToPay(actor: Actor, route?: string): Promise<ClaimToPay[]> {
  const rows = await all<Omit<ClaimToPay, 'claimant' | 'owedMinor'>>(
    `SELECT c.id, c.number, c.title, c.claimant_id AS claimantId, c.award_id AS awardId, c.pay_route AS payRoute, c.currency, c.approved_minor AS approvedMinor,
        c.paid_minor AS paidMinor, c.decided_at AS decidedAt
      FROM budgets_claims c WHERE c.state = 'approved' AND (?2 IS NULL OR c.pay_route = ?2)
        AND (c.claimant_id IS NULL OR ?1 IS NULL OR c.claimant_id NOT IN (${accountScopeSql('?1')}))
      ORDER BY c.decided_at, c.id`, actor.accountId ?? null, route ?? null)
  const out: ClaimToPay[] = []
  for (const row of rows) out.push({ ...row, claimant: row.awardId ? await awardCompanyName(row.awardId) : row.claimantId ? await accountLabel(row.claimantId) : '', owedMinor: row.approvedMinor - row.paidMinor })
  return out
}

/** What a payer may record paid on a claim's own page (BC-30): an approved claim still owed, not their own. */
export async function toPayOn(actor: Actor, claim: Claim, mine: boolean): Promise<{ owedMinor: number, paymentsOn: boolean } | null> {
  const owedMinor = (claim.approvedMinor ?? 0) - claim.paidMinor
  if (mine || claim.state !== 'approved' || owedMinor <= 0 || !(await can(actor, 'budgets.claim.pay')).allowed) return null
  return { owedMinor, paymentsOn: (await enabledModules()).has('payments') }
}

const SCHEDULE_COLUMNS = (['number', 'claimant', 'approvedOn', 'category', 'code', 'amount', 'receipts'] as const)
  .map(key => ({ key, label: say(`budgets.schedule.${key}`) }))

/**
 * BC-32: the parent body's schedule, one row per approved item of each claim it pays that is still
 * owed: what it needs to pay and code each line.
 */
export async function parentBodySchedule(actor: Actor): Promise<{ csv: string, claims: number }> {
  const claims = await claimsToPay(actor, 'parent-body')
  const ids = claims.map(c => c.id)
  const items = ids.length
    ? await all<{ claimId: string, approvedMinor: number, category: string | null, accountId: string | null, receipts: number }>(
        `SELECT i.claim_id AS claimId, i.approved_minor AS approvedMinor, k.name AS category, k.account_id AS accountId,
          (SELECT count(*) FROM core_files f WHERE f.owner_type = 'budgets.claim-item' AND f.owner_id = i.id AND f.state = 'ready') AS receipts
        FROM budgets_claim_items i LEFT JOIN budgets_categories k ON k.id = i.category_id
        WHERE i.claim_id IN (SELECT value FROM json_each(?)) AND i.approved_minor > 0 ORDER BY i.claim_id, i.sort_order, i.id`, JSON.stringify(ids))
    : []
  const codes = await accountCodes(items.flatMap(i => (i.accountId ? [i.accountId] : [])))
  const rows = []
  for (const claim of claims) {
    const approvedOn = claim.decidedAt ? await localDate(claim.decidedAt) : ''
    for (const item of items.filter(i => i.claimId === claim.id)) {
      rows.push({ number: claim.number, claimant: claim.claimant, approvedOn, category: item.category ?? '', code: (item.accountId && codes.get(item.accountId)) || '', amount: major(item.approvedMinor, claim.currency), receipts: item.receipts })
    }
  }
  return { csv: toCsv(rows, SCHEDULE_COLUMNS), claims: claims.length }
}
