// Hire deposits (rules M2, M3, E5; CO-35). The agreement accepted sets what is due; the money is taken
// through Payments as a part owned by Companies and held on `companies.deposits-held`. It goes back
// as a Payments refund, less what the approved settlement keeps; a cancelled engagement's is returned or kept whole.
import { z } from 'zod'
import { first, newId, nowMs, refuse, type Actor, type UnitView } from '#kit'
import { postEntries } from '#modules/finance'
import { intentStatus, outsideAccounts, paymentsOf, recordReceived, requestRefund, type OwnerEntry, type Part } from '#modules/payments'
import { LIMITS, type DepositState } from '../shared/companies'
import type { DepositView } from '../shared/views'
import { expectFigure, moneyWords } from './figures'

const HELD = { key: 'companies.deposits-held' }
const KEPT = { key: 'companies.other-income' }
const OPEN_REFUNDS = ['requested', 'approved', 'sent']

export const takeInput = z.object({
  amountMinor: z.number().int().positive(),
  providerAccountId: z.string().min(1),
  receivedOn: z.iso.date(),
  reference: z.string().trim().min(1).max(LIMITS.reference),
}).strict()

export const closeInput = z.object({
  action: z.enum(['return', 'keep']),
  /** What the screen showed going back; a different figure refuses, quoting both (M5). */
  returnMinor: z.number().int().min(0),
}).strict()

interface Deposit { id: string, state: string, title: string, amountMinor: number, depositState: DepositState, intentId: string | null, productionId: string | null, currency: string }

async function depositOf(engagementId: string): Promise<Deposit | null> {
  return await first<Deposit>(`SELECT id, state, title, deposit_minor AS amountMinor, deposit_state AS depositState, deposit_intent_id AS intentId,
    production_id AS productionId, currency FROM companies_engagements WHERE id = ?`, engagementId) ?? null
}

async function requireDeposit(engagementId: string): Promise<Deposit> {
  const deposit = await depositOf(engagementId)
  if (!deposit) refuse('core.not-found', 'There is no such engagement.', { status: 404 })
  return deposit!
}

/** The kept total of the engagement's approved or paid settlement, or null while none is final (M3). */
async function settledKeep(engagementId: string): Promise<number | null> {
  const row = await first<{ id: string, kept: number | null }>(`SELECT s.id, (SELECT sum(-l.amount_minor) FROM companies_settlement_lines l WHERE l.settlement_id = s.id AND l.kind = 'deposit-kept') AS kept
    FROM companies_settlements s WHERE s.engagement_id = ? AND s.state IN ('approved', 'paid')`, engagementId)
  return row ? row.kept ?? 0 : null
}

function changed(unit: UnitView, actor: Actor | null, deposit: Deposit, move: { to: DepositState, amountMinor: number }): void {
  const { to, amountMinor } = move
  const at = nowMs()
  unit.add({
    sql: 'INSERT INTO companies_engagement_events (id, engagement_id, kind, detail, actor_id, at, created_at) VALUES (?, ?, \'deposit-changed\', ?, ?, ?, ?)',
    params: [newId('cpev'), deposit.id, JSON.stringify({ from: deposit.depositState, to, amountMinor }), actor?.accountId ?? null, at, at],
  })
  unit.audit({ action: 'update', record: ['companies.engagement', deposit.id], detail: { deposit: to, amountMinor } })
}

/** The accepted agreement sets what is due; nothing changes once the money is in (M2). */
export function depositDue(unit: UnitView, engagementId: string, amountMinor: number): void {
  unit.add({
    sql: `UPDATE companies_engagements SET deposit_minor = ?1, deposit_state = CASE WHEN ?1 > 0 THEN 'due' ELSE 'none' END, updated_at = ?2
      WHERE id = ?3 AND deposit_state IN ('none', 'due')`, // not-policy: numbered parameters
    params: [amountMinor, nowMs(), engagementId],
  })
}

/** M2: the deposit received by bank, cheque or any other way the theatre records, settled at once. */
export async function takeDeposit(unit: UnitView, actor: Actor, engagementId: string, input: z.infer<typeof takeInput>): Promise<{ intentId: string }> {
  const deposit = await requireDeposit(engagementId)
  if (deposit.depositState !== 'due') refuse('companies.deposit.not-due', 'No deposit is due on this engagement.', { status: 409, remedy: 'Reload the page.' })
  if (deposit.state === 'cancelled') refuse('companies.engagement.wrong-state', 'This engagement is cancelled.', { status: 409 })
  expectFigure('deposit', input.amountMinor, deposit.amountMinor, deposit.currency)
  const taken = await recordReceived(unit, { owner: { module: 'companies', record: deposit.id }, amountMinor: input.amountMinor, providerAccountId: input.providerAccountId, receivedOn: input.receivedOn, reference: input.reference, by: actor.accountId! })
  changed(unit, actor, deposit, { to: 'held', amountMinor: input.amountMinor })
  return taken
}

/** Payments' settle: the deposit is held, guarded on the statement so a second payment refuses. */
export async function depositSettled(unit: UnitView, part: Part): Promise<OwnerEntry[]> {
  const deposit = await requireDeposit(part.record)
  unit.add({
    sql: 'UPDATE companies_engagements SET deposit_state = \'held\', deposit_intent_id = ?, updated_at = ? WHERE id = ? AND deposit_state = \'due\' AND deposit_minor = ?',
    params: [part.intentId, nowMs(), deposit.id, part.amountMinor],
  }).expect(1, { code: 'companies.deposit.not-due', reason: `The deposit due is ${moneyWords(deposit.amountMinor, deposit.currency)}, or it has been taken already.`, remedy: 'Reload the page.' })
  return [{ account: HELD, amountMinor: -part.amountMinor, productionId: deposit.productionId }]
}

/** Payments' refunded: the money went back, so the deposit is returned, or part-kept when the settlement kept some (M3). */
export async function depositRefunded(unit: UnitView, part: Part, refund: { amountMinor: number }): Promise<OwnerEntry[]> {
  const deposit = await requireDeposit(part.record)
  unit.add({
    sql: `UPDATE companies_engagements SET deposit_state = CASE WHEN ?1 = deposit_minor THEN 'returned' ELSE 'part-kept' END, updated_at = ?2
      WHERE id = ?3 AND deposit_state = 'held' AND ?1 <= deposit_minor`, // not-policy: numbered parameters
    params: [refund.amountMinor, nowMs(), deposit.id],
  }).expect(1, { code: 'companies.deposit.not-held', reason: 'This deposit is not held, so nothing can go back.' })
  changed(unit, null, deposit, { to: refund.amountMinor === deposit.amountMinor ? 'returned' : 'part-kept', amountMinor: refund.amountMinor })
  return [{ account: HELD, amountMinor: refund.amountMinor, productionId: deposit.productionId }]
}

/** What the next step would give back: all of it on a cancelled engagement, else what the final settlement leaves. */
async function plan(deposit: Deposit): Promise<{ keptMinor: number, returnMinor: number } | null> {
  if (deposit.depositState !== 'held') return null
  if (deposit.state === 'cancelled') return { keptMinor: 0, returnMinor: deposit.amountMinor }
  const kept = await settledKeep(deposit.id)
  return kept === null ? null : { keptMinor: kept, returnMinor: deposit.amountMinor - kept }
}

async function openRefund(engagementId: string) {
  return (await paymentsOf('companies', [engagementId])).refunds.find(r => OPEN_REFUNDS.includes(r.state)) ?? null
}

/** M3 and E5: give the deposit back (less any kept by the settlement), or keep a cancelled engagement's whole. */
export async function closeDeposit(unit: UnitView, actor: Actor, engagementId: string, input: z.infer<typeof closeInput>): Promise<{ refundId: string | null }> {
  const deposit = await requireDeposit(engagementId)
  const next = await plan(deposit)
  if (!next) refuse('companies.deposit.not-ready', 'The deposit goes back once the settlement is approved, or when the engagement is cancelled.', { status: 409, remedy: 'Approve the settlement first.' })
  if (await openRefund(deposit.id)) refuse('companies.deposit.returning', 'The deposit is already on its way back.', { status: 409, remedy: 'Reload the page.' })
  if (input.action === 'keep') {
    if (deposit.state !== 'cancelled') refuse('companies.deposit.keep-on-settlement', 'Keep part or all of the deposit on the settlement.', { status: 409, remedy: 'Work the settlement out again with the amount to keep.' })
    expectFigure('amount going back', input.returnMinor, 0, deposit.currency)
    return keepWhole(unit, actor, deposit)
  }
  expectFigure('amount going back', input.returnMinor, next!.returnMinor, deposit.currency)
  if (next!.returnMinor === 0) refuse('companies.deposit.all-kept', 'The settlement keeps all of the deposit, so nothing goes back.', { status: 409 })
  const part = (await intentStatus(deposit.intentId!))?.parts.find(p => p.owner.module === 'companies' && p.owner.record === deposit.id)
  if (!part) refuse('companies.deposit.not-held', 'This deposit was not taken here, so hand it back the way it came.', { status: 409 })
  const asked = await requestRefund(unit, { partId: part!.id, amountMinor: next!.returnMinor, requestedBy: actor.accountId ?? null })
  unit.audit({ action: 'update', record: ['companies.engagement', deposit.id], detail: { deposit: 'return-asked', refundId: asked.refundId, amountMinor: next!.returnMinor } })
  return { refundId: asked.refundId }
}

async function keepWhole(unit: UnitView, actor: Actor, deposit: Deposit): Promise<{ refundId: null }> {
  unit.add({ sql: 'UPDATE companies_engagements SET deposit_state = \'kept\', updated_at = ? WHERE id = ? AND deposit_state = \'held\'', params: [nowMs(), deposit.id] })
    .expect(1, { code: 'companies.deposit.not-held', reason: 'Someone changed this deposit just now.', remedy: 'Reload the page.' })
  await postEntries(unit, {
    key: `companies:deposit:${deposit.id}:kept`,
    source: { module: 'companies', type: 'engagement', id: deposit.id },
    kind: 'recognition',
    currency: deposit.currency,
    entries: [{ account: HELD, amountMinor: deposit.amountMinor, productionId: deposit.productionId }, { account: KEPT, amountMinor: -deposit.amountMinor, productionId: deposit.productionId }],
  })
  changed(unit, actor, deposit, { to: 'kept', amountMinor: deposit.amountMinor })
  return { refundId: null }
}

/** S8 and M3: approving a settlement keeps the deposit when it keeps all of it, and holds it again when a correction keeps less (S10). */
export function keptBySettlement(unit: UnitView, engagementId: string, keptMinor: number): void {
  unit.add({
    sql: `UPDATE companies_engagements SET deposit_state = CASE WHEN ?1 = deposit_minor THEN 'kept' ELSE 'held' END, updated_at = ?2
      WHERE id = ?3 AND deposit_state IN ('held', 'kept') AND deposit_minor > 0`, // not-policy: numbered parameters
    params: [keptMinor, nowMs(), engagementId],
  })
}

/**
 * What a new settlement version may keep from the deposit (M3, S10): up to all of it while nothing of it
 * has gone back, else exactly what the version it corrects kept.
 */
export async function keepRule(engagementId: string, before: number | null): Promise<{ upTo: number, only: number | null }> {
  const deposit = await depositOf(engagementId)
  const refunds = deposit ? (await paymentsOf('companies', [deposit.id])).refunds.filter(r => !['declined', 'failed'].includes(r.state)) : []
  if (deposit && ['held', 'kept'].includes(deposit.depositState) && !refunds.length) return { upTo: deposit.amountMinor, only: null }
  return before === null ? { upTo: 0, only: null } : { upTo: before, only: before }
}

/** The deposit section of the Settlement tab, with the steps open to this person. */
export async function depositView(engagementId: string, manage: boolean): Promise<DepositView> {
  const deposit = await requireDeposit(engagementId)
  const [next, returning, accounts] = await Promise.all([plan(deposit), openRefund(deposit.id), manage ? outsideAccounts() : Promise.resolve([])])
  return {
    amountMinor: deposit.amountMinor,
    state: deposit.depositState,
    currency: deposit.currency,
    keptMinor: next?.keptMinor ?? 0,
    returnMinor: next?.returnMinor ?? 0,
    returning: returning ? { amountMinor: returning.amountMinor, state: returning.state } : null,
    canTake: manage && deposit.depositState === 'due' && deposit.state !== 'cancelled',
    canReturn: manage && !returning && !!next && next.returnMinor > 0,
    canKeep: manage && !returning && !!next && deposit.state === 'cancelled',
    accounts,
  }
}
