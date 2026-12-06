// Working out a settlement (spec part 3, rules S1 to S4, CO-30 and CO-31): the latest accepted agreement
// applied to Finance's production statement as it stood at `statement_as_of`. Every figure is integer
// minor units; a share rounds down to the penny in the theatre's favour, and the line keeps what it was of.
import { z } from 'zod'
import { all, first, isEnabled, newId, nowMs, refuse } from '#kit'
import type { Actor, UnitView } from '#kit'
import { productionTakings } from '#modules/finance'
import type { Taking } from '#modules/finance'
import { LIMITS } from '../shared/companies'
import { settlementLines, settlements } from './db/schema'
import type { Engagement } from './engagements'
import { bookedHoursMs, hireBookings, hireSource } from './hires'
import { keepRule } from './deposits'
import { chargeLines } from './charges'
import { beginCorrection, correctedBy, needReason } from './corrections'
import { moneyWords } from './figures'

const TICKETS = ['box-office.deferred-ticket-income', 'box-office.ticket-income']
const FEES = ['box-office.booking-fee-income']
const BP = 10_000 // not-policy: basis points in a whole
const HOUR_MS = 3_600_000 // not-policy: an hour
const hoursText = (hours: number) => String(Math.round(hours * 100) / 100) // not-policy: two decimal places on a statement line

export const prepareInput = z.object({
  statementAsOf: z.number().int().optional(),
  /** M3: what to keep from the deposit held; never more than it. */
  depositKeptMinor: z.number().int().min(0).default(0),
  /** S10: why an approved or paid version is being corrected; needed only then. */
  correctionReason: z.string().trim().min(1).max(LIMITS.reason).optional(),
  adjustments: z.array(z.object({ label: z.string().trim().min(1).max(LIMITS.lineLabel), amountMinor: z.number().int().refine(v => v !== 0, 'An adjustment needs an amount.') })).max(LIMITS.adjustments).default([]),
})

interface Terms { id: string, dealType: string, companyShareBp: number | null, shareBasis: string | null, guaranteeMinor: number | null, hireFeeMinor: number | null, hireFeeBasis: string | null }
export interface DraftLine { kind: string, label: string, amountMinor: number, rateBp?: number | null, ofMinor?: number | null, sourceRef?: string | null }
interface Figures { grossMinor: number, refundsMinor: number, feesMinor: number, basisMinor: number }

/** Rule S3: gross ticket income and its refunds, and the booking fees the theatre kept, from the ledger. */
export function figuresOf(takings: Taking[], currency: string, netOfFees: boolean): Figures {
  const sum = (keys: string[], kind?: string) => takings.filter(t => t.currency === currency && keys.includes(t.systemKey ?? '') && (!kind || t.postingKind === kind)).reduce((n, t) => n + t.creditsMinor, 0)
  const grossMinor = sum(TICKETS, 'sale')
  const refundsMinor = -sum(TICKETS, 'refund')
  const feesMinor = sum(FEES)
  return { grossMinor, refundsMinor, feesMinor, basisMinor: grossMinor - refundsMinor - (netOfFees ? feesMinor : 0) }
}

const share = (basisMinor: number, bp: number): DraftLine => ({ kind: 'company-share', label: `Company share, ${bp / 100}%`, amountMinor: Math.floor(Math.max(basisMinor, 0) * bp / BP), rateBp: bp, ofMinor: basisMinor })

async function hireUnits(engagement: Engagement, basis: string | null): Promise<number> {
  if (basis === 'per-performance')
    return (await first<{ n: number }>('SELECT count(*) AS n FROM core_performances WHERE production_id = ? AND state <> \'cancelled\'', engagement.productionId))!.n
  if (basis === 'per-hour')
    return (await bookedHoursMs(engagement.id) ?? (await first<{ ms: number | null }>('SELECT sum(ends_at - starts_at) AS ms FROM companies_calls WHERE engagement_id = ?', engagement.id))!.ms ?? 0) / HOUR_MS
  return 1
}

/** Rule S2: the lines a deal type gives; positive is owed to the company, negative is owed by it. */
export async function dealLines(engagement: Engagement, terms: Terms, basisMinor: number): Promise<DraftLine[]> {
  const bp = terms.companyShareBp ?? 0
  const guarantee = terms.guaranteeMinor ?? 0
  if (terms.dealType === 'split') return [share(basisMinor, bp)]
  if (terms.dealType === 'guarantee') return [{ kind: 'company-share', label: 'Guarantee', amountMinor: guarantee }]
  if (terms.dealType === 'guarantee-or-split') {
    const split = share(basisMinor, bp)
    return guarantee > split.amountMinor ? [split, { kind: 'guarantee-top-up', label: 'Top-up to the guarantee', amountMinor: guarantee - split.amountMinor }] : [split]
  }
  if (terms.dealType === 'hire') {
    const units = await hireUnits(engagement, terms.hireFeeBasis)
    const label = terms.hireFeeBasis === 'flat' ? 'Hire fee' : terms.hireFeeBasis === 'per-performance' ? `Hire fee, ${units} performances` : `Hire fee, ${hoursText(units)} hours`
    return [{ kind: 'hire-fee', label, amountMinor: -Math.round((terms.hireFeeMinor ?? 0) * units) }]
  }
  return []
}

async function acceptedTerms(engagementId: string): Promise<Terms> {
  const terms = await first<Terms>(`SELECT id, deal_type AS dealType, company_share_bp AS companyShareBp, share_basis AS shareBasis, guarantee_minor AS guaranteeMinor,
    hire_fee_minor AS hireFeeMinor, hire_fee_basis AS hireFeeBasis FROM companies_agreements WHERE engagement_id = ? AND state = 'accepted' ORDER BY version DESC LIMIT 1`, engagementId)
  if (!terms) refuse('companies.settlement.no-agreement', 'This engagement has no accepted agreement to settle by.', { status: 409, remedy: 'Send terms and have the company accept them first.' })
  return terms
}

/** Rule S1: one version at a time; a draft, proposed, queried or agreed one is superseded by the next, an approved one is final. */
interface Current { id: string, version: number, state: string, invoiced: number }
async function current(engagementId: string): Promise<Current | null> {
  return await first('SELECT id, version, state, invoice_ref IS NOT NULL AS invoiced FROM companies_settlements WHERE engagement_id = ? AND state NOT IN (\'superseded\', \'void\')', engagementId) ?? null
}

async function nextVersion(engagementId: string): Promise<number> {
  return ((await first<{ v: number | null }>('SELECT max(version) AS v FROM companies_settlements WHERE engagement_id = ?', engagementId))!.v ?? 0) + 1
}

/** M3: a deposit kept is its own line, in the theatre's favour, settled from the deposit and never in the balance. */
async function keptLine(engagement: Engagement, keptMinor: number, before: number | null): Promise<DraftLine[]> {
  const rule = await keepRule(engagement.id, before)
  if (rule.only !== null && keptMinor !== rule.only)
    refuse('companies.settlement.keep-fixed', `Part of the deposit has gone back, so this version keeps ${moneyWords(rule.only, engagement.currency)}, as the one it corrects did.`, { status: 422, fields: { depositKeptMinor: 'companies.settlement.keep-fixed' } })
  if (keptMinor > rule.upTo) refuse('companies.settlement.keep-too-much', rule.upTo ? `Only ${moneyWords(rule.upTo, engagement.currency)} is held as a deposit.` : 'No deposit is held for this engagement.', { status: 422, fields: { depositKeptMinor: 'companies.settlement.keep-too-much' } })
  return keptMinor ? [{ kind: 'deposit-kept', label: 'Deposit kept', amountMinor: -keptMinor }] : []
}

/** S10: the version being replaced, and when it is a correction what the approved version before kept from the deposit. */
async function replacing(engagement: Engagement, input: z.infer<typeof prepareInput>): Promise<{ before: Current | null, correcting: boolean, withdrawing: boolean, keptBefore: number | null }> {
  const before = await current(engagement.id)
  const final = !!before && ['approved', 'paid'].includes(before.state)
  if (final) needReason(input.correctionReason, before!.version, before!.state)
  const withdrawing = final && await isEnabled('invoicing')
  if (withdrawing && (before!.state !== 'approved' || before!.invoiced))
    refuse('companies.settlement.invoiced', 'Its invoice or bill has been issued, so this settlement is corrected by crediting it.', { status: 409, remedy: 'Credit it in Invoices, then work the settlement out again.' })
  if (engagement.state === 'settled' && !final) refuse('companies.engagement.wrong-state', 'This engagement is settled.', { status: 409 })
  const approved = final ? await keptOf(before!.id) : before ? (await correctedBy(before.id))?.keptMinor ?? null : null
  return { before, correcting: final, withdrawing, keptBefore: approved }
}

async function keptOf(settlementId: string): Promise<number> {
  return (await first<{ n: number | null }>('SELECT sum(-amount_minor) AS n FROM companies_settlement_lines WHERE settlement_id = ? AND kind = \'deposit-kept\'', settlementId))!.n ?? 0
}

/** CO-30 and CO-31: a new draft version, read from the ledger as it stood at `statementAsOf`. */
/** When the engagement first used the theatre: its first performance, or a hire's first booking or call when it has no production. */
async function openedAt(engagement: Engagement): Promise<number | null> {
  if (engagement.productionId) return (await first<{ at: number | null }>('SELECT min(starts_at) AS at FROM core_performances WHERE production_id = ? AND state <> \'cancelled\'', engagement.productionId))?.at ?? null
  const booked = (await hireBookings(engagement.id, await hireSource())).map(b => b.startsAt)
  const called = (await first<{ at: number | null }>('SELECT min(starts_at) AS at FROM companies_calls WHERE engagement_id = ?', engagement.id))?.at
  const starts = [...booked, ...(called ? [called] : [])]
  return starts.length ? Math.min(...starts) : null
}

/** The production's figures at `asOf`; a hire with no production has no takings to read. */
async function figuresFor(engagement: Engagement, terms: Terms, asOf: number): Promise<Figures> {
  if (!engagement.productionId) return { grossMinor: 0, refundsMinor: 0, feesMinor: 0, basisMinor: 0 }
  return figuresOf(await productionTakings(engagement.productionId, asOf), engagement.currency, terms.shareBasis === 'net-of-fees')
}

export async function prepareSettlement(unit: UnitView, actor: Actor, engagement: Engagement, input: z.infer<typeof prepareInput>): Promise<{ settlementId: string, balanceMinor: number }> {
  // A hire may have no production (E1): it settles its fee, with no statement to read.
  if (!engagement.productionId && engagement.kind !== 'hire') refuse('companies.settlement.no-production', 'This engagement has no production, so there is no statement to settle.', { status: 409, remedy: 'Link the production first.' })
  if (engagement.state === 'cancelled') refuse('companies.engagement.wrong-state', 'This engagement is cancelled.', { status: 409 })
  const { before, correcting, withdrawing, keptBefore } = await replacing(engagement, input)
  const at = nowMs()
  const asOf = Math.min(input.statementAsOf ?? at, at)
  const opening = await openedAt(engagement)
  if (!opening || opening > at) refuse('companies.settlement.too-early', 'A settlement can be prepared once the first performance has started.', { status: 409 })
  const terms = await acceptedTerms(engagement.id)
  const figures = await figuresFor(engagement, terms, asOf)
  // A line for nothing (a split of no takings yet) is left out: the lines table only lets a note be zero.
  const lines: DraftLine[] = [...await dealLines(engagement, terms, figures.basisMinor), ...await chargeLines(engagement), ...input.adjustments.map(a => ({ kind: 'adjustment', label: a.label, amountMinor: a.amountMinor })), ...await keptLine(engagement, input.depositKeptMinor, keptBefore)]
    .filter(l => l.amountMinor !== 0)
  const balanceMinor = lines.filter(l => l.kind !== 'deposit-kept').reduce((n, l) => n + l.amountMinor, 0)
  if (correcting) beginCorrection(unit, actor, { id: before!.id, engagementId: engagement.id, state: before!.state, withdrawing })
  else if (before) unit.add({ sql: 'UPDATE companies_settlements SET state = \'superseded\', updated_at = ? WHERE id = ? AND state = ?', params: [at, before.id, before.state] })
    .expect(1, { code: 'companies.settlement.changed-elsewhere', reason: 'Someone changed this settlement just now.', remedy: 'Reload the page.' })
  const [settlementId] = unit.insertSet(settlements, [{
    engagementId: engagement.id, version: await nextVersion(engagement.id), supersedesId: before?.id ?? null, agreementId: terms.id, statementAsOf: asOf,
    ...figures, balanceMinor, currency: engagement.currency, state: 'draft', preparedBy: actor.accountId ?? null,
  }])
  unit.insertSet(settlementLines, lines.map((l, i) => ({ settlementId: settlementId!, kind: l.kind as never, label: l.label, amountMinor: l.amountMinor, rateBp: l.rateBp ?? null, ofMinor: l.ofMinor ?? null, sourceRef: l.sourceRef ?? null, posts: true, sort: i + 1 })))
  unit.add({
    sql: 'INSERT INTO companies_engagement_events (id, engagement_id, kind, detail, actor_id, at, created_at) VALUES (?, ?, \'settlement-drafted\', ?, ?, ?, ?)',
    params: [newId('cpev'), engagement.id, JSON.stringify({ settlementId: settlementId!, balanceMinor, ...(correcting ? { corrects: before!.id, reason: input.correctionReason } : {}) }), actor.accountId ?? null, at, at],
  })
  unit.audit({ action: 'create', record: ['companies.settlement', settlementId!], detail: { balanceMinor, ...(correcting ? { corrects: before!.id } : {}) } })
  return { settlementId: settlementId!, balanceMinor }
}

/** The lines of every version of an engagement's settlement, for the screens. */
export function linesOf(engagementId: string) {
  return all<DraftLine & { id: string, settlementId: string }>(`SELECT id, settlement_id AS settlementId, kind, label, amount_minor AS amountMinor, rate_bp AS rateBp, of_minor AS ofMinor
    FROM companies_settlement_lines WHERE settlement_id IN (SELECT id FROM companies_settlements WHERE engagement_id = ?) ORDER BY sort, id`, engagementId)
}
