// A settlement through Invoices (rules S8 to S10, M2; IE-25): a bill when the company is owed, an invoice
// when it owes, from every line that posts but a deposit kept, which stays with Payments and posts here.
import { all, first, newId, nowMs, type Actor, type UnitView } from '#kit'
import { reversePosting, type EntryInput } from '#modules/finance'
import { markPaid, requireSettlement } from './settlements'

const SYSTEM: Actor = { kind: 'system' }

interface Owned { id: string, kind: string, label: string, amountMinor: number }
interface Head { companyId: string, title: string, version: number, currency: string, productionId: string | null }

const head = (id: string) => first<Head>(`SELECT e.company_id AS companyId, e.title, s.version, s.currency, e.production_id AS productionId
  FROM companies_settlements s JOIN companies_engagements e ON e.id = s.engagement_id WHERE s.id = ? AND s.state = 'approved'`, id)

/** The lines Invoices draws: those that post, but a deposit kept (M2). */
export const invoicedLines = (settlementId: string) => all<Owned>(`SELECT id, kind, label, amount_minor AS amountMinor FROM companies_settlement_lines
  WHERE settlement_id = ? AND posts = 1 AND amount_minor <> 0 AND kind <> 'deposit-kept' ORDER BY sort, id`, settlementId)

// Documents raised before ruling R6 carry one netted line under this key; credits still ask for its entries.
const NET = 'net'

/** invoicing.line-owner: an approved settlement's lines, one each (ruling R6), a line against the total shown as a deduction. */
export async function settlementLines(sourceType: string, id: string) {
  const s = sourceType === 'settlement' ? await head(id) : null
  if (!s) return null
  const lines = await invoicedLines(id)
  const total = lines.reduce((n, l) => n + l.amountMinor, 0)
  if (!total) return null
  const sign = total > 0 ? 1 : -1
  return {
    counterparty: { module: 'companies', id: s.companyId },
    direction: total > 0 ? 'in' as const : 'out' as const,
    reference: `${s.title}, settlement ${s.version}`,
    lines: lines.map(l => ({ key: l.id, description: l.label, quantityMilli: 1000, unitMinor: sign * l.amountMinor, productionId: s.productionId, taxCode: taxCodeOf(l) })), // not-policy: one of it
  }
}

/** Rule M1's income side for a line: what the company is owed is its share; what it owes is hire or other income. */
function accountFor(line: Owned): string {
  if (line.kind === 'company-share' || line.kind === 'guarantee-top-up') return 'companies.company-share'
  if (line.kind === 'adjustment') return line.amountMinor > 0 ? 'companies.company-share' : 'companies.other-income'
  return 'companies.hire-income'
}

/**
 * Ruling R6's default: the company share and its top-up are the company's own supply, outside the theatre's VAT; the rest,
 * an adjustment in the company's favour included, takes the usual code (week review ruling 7).
 */
const OUTSIDE_VAT = new Set(['company-share', 'guarantee-top-up'])
const taxCodeOf = (line: Owned): string | null => OUTSIDE_VAT.has(line.kind) ? 'none' : null

/** Shares `amountMinor` across the lines in proportion to each, the rounding left on the first. */
function spread(lines: Owned[], amountMinor: number): number[] {
  const total = lines.reduce((n, l) => n + l.amountMinor, 0)
  const shares = lines.map(l => Math.trunc(l.amountMinor * amountMinor / total))
  shares[0]! += amountMinor - shares.reduce((n, v) => n + v, 0)
  return shares
}

/** I-36: entries on Companies' own accounts totalling what Invoices asks; the net line's split back by line. */
export async function settlementEntries(posting: { sourceId: string, key: string, amountMinor: number }): Promise<EntryInput[]> {
  const s = await first<{ productionId: string | null }>('SELECT e.production_id AS productionId FROM companies_settlements s JOIN companies_engagements e ON e.id = s.engagement_id WHERE s.id = ?', posting.sourceId)
  const lines = (await invoicedLines(posting.sourceId)).filter(l => posting.key === NET || l.id === posting.key)
  if (!s || !lines.length) return []
  const shares = posting.key === NET ? spread(lines, posting.amountMinor) : [posting.amountMinor]
  return lines.map((l, i) => ({ account: { key: accountFor(l) }, amountMinor: shares[i]!, productionId: s.productionId }))
}

/** I-39 and S9: the document issued is noted; paid in full, the settlement is paid and the engagement settled. */
export async function documentMoved(unit: UnitView, settlementId: string, p: { invoiceId: string, step: 'issued' | 'paid' | 'credited', inFull?: boolean }): Promise<void> {
  const settlement = await requireSettlement(settlementId)
  const noted = await first<{ invoiceRef: string | null }>('SELECT invoice_ref AS invoiceRef FROM companies_settlements WHERE id = ?', settlementId)
  if (!noted?.invoiceRef) {
    unit.add({ sql: 'UPDATE companies_settlements SET invoice_ref = ?, updated_at = ? WHERE id = ? AND invoice_ref IS NULL', params: [p.invoiceId, nowMs(), settlementId] })
    unit.audit({ action: 'update', record: ['companies.settlement', settlementId], detail: { invoiceRef: p.invoiceId } })
  }
  if (p.step === 'paid' && settlement.state === 'approved') {
    markPaid(unit, SYSTEM, settlement)
    unit.audit({ action: 'state', record: ['companies.settlement', settlementId], detail: { from: 'approved', to: 'paid', invoiceId: p.invoiceId } })
  }
  if (p.step === 'credited' && p.inFull && ['approved', 'paid'].includes(settlement.state)) await reopen(unit, settlement)
}

/** S10: credited in full, the settlement is void, what it posted itself (a deposit kept) reversed, and its engagement waits for a new version. */
async function reopen(unit: UnitView, settlement: { id: string, engagementId: string, state: string }): Promise<void> {
  const at = nowMs()
  const posted = await first<{ postingId: string | null }>('SELECT posting_id AS postingId FROM companies_settlements WHERE id = ?', settlement.id)
  if (posted?.postingId) await reversePosting(unit, posted.postingId, { occurredAt: at })
  // M3: the deposit it kept is held again, for the next version to keep or give back.
  if (posted?.postingId) unit.add({ sql: 'UPDATE companies_engagements SET deposit_state = \'held\', updated_at = ? WHERE id = ? AND deposit_state = \'kept\'', params: [at, settlement.engagementId] })
  unit.add({ sql: 'UPDATE companies_settlements SET state = \'void\', updated_at = ? WHERE id = ? AND state = ?', params: [at, settlement.id, settlement.state] }).expect(1)
  unit.add({
    sql: `INSERT INTO companies_engagement_events (id, engagement_id, kind, from_state, to_state, detail, at, created_at)
          SELECT ?, id, 'moved', state, 'completed', ?, ?, ? FROM companies_engagements WHERE id = ? AND state = 'settled'`,
    params: [newId('cpev'), JSON.stringify({ settlementId: settlement.id, credited: true }), at, at, settlement.engagementId],
  })
  unit.add({ sql: 'UPDATE companies_engagements SET state = \'completed\', updated_at = ? WHERE id = ? AND state = \'settled\'', params: [at, settlement.engagementId] })
  unit.audit({ action: 'state', record: ['companies.settlement', settlement.id], detail: { from: settlement.state, to: 'void', reason: 'credited' } })
}
