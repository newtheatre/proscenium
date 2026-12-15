// A settlement after drafting (spec part 3, rules S5, S6, S9 and M4; CO-32 and CO-34): proposed to the
// company, agreed or queried by a contact, and once approved, paid by payments recorded against it
// while Invoices is off. Paying it in full settles the engagement.
import { z } from 'zod'
import { all, isEnabled, newId, nowMs, refuse } from '#kit'
import type { Actor, UnitOfWork } from '#kit'
import { notify } from '#modules/core'
import { postEntries } from '#modules/finance'
import { LIMITS, PAYMENT_METHODS } from '../shared/companies'
import type { SettlementPaymentRow, SettlementVersion } from '../shared/views'
import type { Engagement } from './engagements'
import { linesOf } from './settlement-draft'
import { correctionsOf, paidSigned } from './corrections'
import { CHANGED, history, markPaid } from './settlements'
import { expectFigure, moneyWords } from './figures'
import type { Settlement } from './settlements'
import { PERSON } from './views'

export const answerInput = z.object({
  answer: z.enum(['agreed', 'queried']),
  note: z.string().trim().max(LIMITS.query).optional(),
  balanceMinor: z.number().int(),
}).refine(a => a.answer !== 'queried' || !!a.note, { path: ['note'], message: 'Say what you would like checked.' })

export const paymentInput = z.object({
  amountMinor: z.number().int().positive(),
  method: z.enum(PAYMENT_METHODS).exclude(['payments']),
  reference: z.string().trim().max(LIMITS.reference).optional(),
  outstandingMinor: z.number().int(),
})

/** Rule S5: proposing freezes nothing new (the figures never change) and tells the contacts who receive settlements. */
export async function proposeSettlement(unit: UnitOfWork, actor: Actor, engagement: Engagement, settlement: Settlement): Promise<void> {
  if (!['draft', 'queried'].includes(settlement.state))
    refuse('companies.settlement.wrong-state', `This settlement is ${settlement.state}, so it cannot be proposed.`, { status: 409, remedy: 'Reload the page.' })
  const contacts = await all<{ account_id: string }>('SELECT account_id FROM companies_contacts k WHERE company_id = ? AND ended_at IS NULL AND EXISTS (SELECT 1 FROM json_each(k.receives) r WHERE r.value = \'settlement\')', engagement.companyId)
  if (!contacts.length) refuse('companies.settlement.no-recipient', 'No contact of this company is set to receive settlements.', { status: 409, remedy: 'Set a contact to receive settlements first.' })
  const at = nowMs()
  unit.add({ sql: 'UPDATE companies_settlements SET state = \'proposed\', proposed_at = ?, answered_at = NULL, updated_at = ? WHERE id = ? AND state = ?', params: [at, at, settlement.id, settlement.state] }).expect(1, CHANGED)
  history(unit, actor, { settlement, kind: 'settlement-proposed', to: 'proposed' })
  await notify(unit, 'companies.settlement-proposed', {
    to: contacts.map(c => c.account_id),
    variables: { title: engagement.title, balance: moneyWords(Math.abs(settlement.balanceMinor), settlement.currency), owed: settlement.balanceMinor >= 0 ? 'to you' : 'by you' },
    subject: ['companies.settlement', settlement.id],
    dedupeKey: `companies:settlement-proposed:${settlement.id}:${at}`,
  })
}

/** Rule S5 and S6: a contact agrees, or queries with a note, which returns it to the preparer. */
export function answerSettlement(unit: UnitOfWork, actor: Actor, settlement: Settlement, input: z.infer<typeof answerInput>): void {
  expectFigure('balance', input.balanceMinor, settlement.balanceMinor, settlement.currency)
  if (settlement.state !== 'proposed') refuse('companies.settlement.wrong-state', `This settlement is ${settlement.state}, so it cannot be answered.`, { status: 409, remedy: 'Reload the page.' })
  const at = nowMs()
  const agreed = input.answer === 'agreed'
  unit.add({
    sql: 'UPDATE companies_settlements SET state = ?, answered_at = ?, agreed_by = ?, query_note = ?, queried_by = ?, updated_at = ? WHERE id = ? AND state = \'proposed\' AND balance_minor = ?',
    params: [input.answer, at, agreed ? actor.accountId ?? null : null, agreed ? null : input.note ?? null, agreed ? null : actor.accountId ?? null, at, settlement.id, settlement.balanceMinor],
  }).expect(1, CHANGED)
  history(unit, actor, { settlement, kind: 'settlement-answered', to: input.answer })
}

/** What is still to pay on an approved settlement, signed as the balance is: payments against earlier versions count (S10). */
export async function outstanding(settlement: Settlement): Promise<number> {
  return settlement.balanceMinor - await paidSigned(settlement.engagementId)
}

/**
 * Rule M4 (CO-34): with Invoices off, money paid to the company (or received from it) by bank transfer
 * or cheque, posted against what is owed. More than is outstanding refuses, quoting both figures.
 */
export async function recordPayment(unit: UnitOfWork, actor: Actor, settlement: Settlement, input: z.infer<typeof paymentInput>): Promise<{ paymentId: string, paid: boolean }> {
  if (await isEnabled('invoicing')) refuse('companies.settlement.invoiced', 'Invoices is on, so payments are recorded against the invoice or bill.', { status: 409, remedy: 'Open the settlement\'s invoice or bill.' })
  if (settlement.state !== 'approved') refuse('companies.settlement.wrong-state', `This settlement is ${settlement.state}, so no payment can be recorded.`, { status: 409, remedy: 'Approve it first.' })
  const owed = await outstanding(settlement)
  const left = Math.abs(owed)
  expectFigure('amount outstanding', input.outstandingMinor, left, settlement.currency)
  if (input.amountMinor > left)
    refuse('companies.settlement.overpaid', `${moneyWords(input.amountMinor, settlement.currency)} is more than the ${moneyWords(left, settlement.currency)} outstanding.`, { status: 422, remedy: 'Record no more than is outstanding.', fields: { amountMinor: 'More than is outstanding.' } })
  const direction = owed > 0 ? 'out' : 'in'
  const paymentId = newId('cpsp')
  const postingId = await postEntries(unit, {
    key: `companies:settlement-payment:${paymentId}`,
    source: { module: 'companies', type: 'settlement', id: settlement.id },
    kind: 'payout',
    currency: settlement.currency,
    entries: direction === 'out'
      ? [{ account: { key: 'companies.payable' }, amountMinor: input.amountMinor, productionId: settlement.productionId }, { account: { key: 'companies.paid-out' }, amountMinor: -input.amountMinor, productionId: settlement.productionId }]
      : [{ account: { key: 'companies.paid-out' }, amountMinor: input.amountMinor, productionId: settlement.productionId }, { account: { key: 'companies.receivable' }, amountMinor: -input.amountMinor, productionId: settlement.productionId }],
  })
  unit.add({
    sql: `INSERT INTO companies_settlement_payments (id, settlement_id, direction, amount_minor, method, reference, posting_id, recorded_by, created_at)
          SELECT ?, ?, ?, ?, ?, ?, ?, ?, ? WHERE (SELECT coalesce(sum(CASE direction WHEN 'out' THEN amount_minor ELSE -amount_minor END), 0) FROM companies_settlement_payments
            WHERE settlement_id IN (SELECT id FROM companies_settlements WHERE engagement_id = ?)) = ?`,
    params: [paymentId, settlement.id, direction, input.amountMinor, input.method, input.reference ?? null, postingId, actor.accountId ?? null, nowMs(), settlement.engagementId, settlement.balanceMinor - owed],
  }).expect(1, { code: 'companies.settlement.overpaid', reason: 'Someone recorded a payment against this settlement just now.', remedy: 'Reload to see what is outstanding.' })
  unit.audit({ action: 'create', record: ['companies.settlement', settlement.id], detail: { paymentId, direction, amountMinor: input.amountMinor } })
  const paid = input.amountMinor === left
  if (paid) markPaid(unit, actor, settlement)
  return { paymentId, paid }
}

/** Every version of an engagement's settlement, newest first, with its lines and payments; contacts never see drafts. */
export async function settlementVersions(engagementId: string, options: { staff: boolean }): Promise<Omit<SettlementVersion, 'canApprove' | 'canRecordPayment'>[]> {
  const [rows, lines, payments, corrects] = await Promise.all([
    all<Omit<SettlementVersion, 'lines' | 'payments' | 'outstandingMinor' | 'paysOut' | 'corrects' | 'canApprove' | 'canRecordPayment'>>(`SELECT s.id, s.version, s.state, s.statement_as_of AS statementAsOf,
        s.gross_minor AS grossMinor, s.refunds_minor AS refundsMinor, s.fees_minor AS feesMinor, s.basis_minor AS basisMinor, s.balance_minor AS balanceMinor,
        s.currency, s.proposed_at AS proposedAt, s.answered_at AS answeredAt, s.query_note AS queryNote, s.invoice_ref IS NOT NULL AS invoiced,
        (SELECT ${PERSON} FROM core_accounts a WHERE a.id = s.prepared_by) AS preparer
      FROM companies_settlements s WHERE s.engagement_id = ? ${options.staff ? '' : 'AND s.proposed_at IS NOT NULL AND s.state NOT IN (\'draft\', \'superseded\', \'void\')'} ORDER BY s.version DESC`, engagementId),
    linesOf(engagementId),
    all<SettlementPaymentRow & { settlementId: string }>(`SELECT id, settlement_id AS settlementId, direction, amount_minor AS amountMinor, method, reference, created_at AS createdAt
      FROM companies_settlement_payments WHERE settlement_id IN (SELECT id FROM companies_settlements WHERE engagement_id = ?) ORDER BY created_at, id`, engagementId),
    correctionsOf(engagementId),
  ])
  // S10: the version that stands shows every payment made against the settlement, and what is left of it.
  const paid = payments.reduce((n, p) => n + (p.direction === 'out' ? p.amountMinor : -p.amountMinor), 0)
  return rows.map((r) => {
    const live = !['superseded', 'void'].includes(r.state)
    const shown = payments.filter(p => live || p.settlementId === r.id).map(({ settlementId: _, ...p }) => p)
    const owed = r.balanceMinor - (live ? paid : 0)
    return {
      ...r,
      queryNote: options.staff ? r.queryNote : null,
      invoiced: !!r.invoiced,
      lines: lines.filter(l => l.settlementId === r.id).map(({ settlementId: _, ...l }) => ({ ...l, rateBp: l.rateBp ?? null, ofMinor: l.ofMinor ?? null })),
      payments: shown,
      outstandingMinor: Math.abs(owed),
      paysOut: owed > 0,
      corrects: corrects.get(r.id) ?? null,
    }
  })
}
