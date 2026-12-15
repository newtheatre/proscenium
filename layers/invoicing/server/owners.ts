// Invoices raised by other modules (I-19, I-36 to I-38): a draft made from the owner's lines, never
// issued unattended; on issue or credit each owned line posts the owner's entries, checked to the penny.
import { all, first, newId, nowMs, refuse, today, useSetting, type UnitView } from '#kit'
import { listTaxCodes, type EntryInput } from '#modules/finance'
import { lineNet, lineTax } from '../shared/invoices'
import { lines as lineTable } from './db/schema'
import type { Invoice, Line } from './invoices'
import type { Counterparty } from './points/counterparty'
import type { LineOwner, OwnedInvoice, OwnedPosting } from './points/line-owner'
import { contributed } from './contributed'
import { partyTerms } from './parties'
import { defaultSeries } from './series'

async function ownedLines(answer: OwnedInvoice, partyTaxCode: string | null) {
  const registered = await useSetting('finance.tax.registered') === true
  const rates = new Map((await listTaxCodes({ activeOnly: true })).map(c => [c.code, c.rateBasisPoints]))
  const fallback = registered ? partyTaxCode ?? await useSetting('finance.tax.default-code') as string : 'none'
  return answer.lines.map((l, position) => {
    const taxCode = registered && l.taxCode && rates.has(l.taxCode) ? l.taxCode : fallback
    const netMinor = lineNet(l.quantityMilli, l.unitMinor)
    const taxRateBp = registered ? rates.get(taxCode) ?? 0 : 0
    return { position, description: l.description, quantityMilli: l.quantityMilli, unitMinor: l.unitMinor, netMinor, taxCode, taxRateBp, taxMinor: lineTax(netMinor, taxRateBp), ownerKey: l.key, productionId: l.productionId ?? null }
  })
}

/** What the owner answers for its record, with the party and, for an invoice, the series; null when there is nothing to raise. */
async function ownerAnswer(module: string, sourceType: string, sourceId: string) {
  if (await first("SELECT 1 FROM invoicing_invoices WHERE kind = 'invoice' AND source_module = ? AND source_type = ? AND source_id = ?", module, sourceType, sourceId)) return null
  const answer = await (await contributed<LineOwner>('invoicing.line-owner', module))?.lines(sourceType, sourceId) ?? null
  if (!answer?.lines.length) return null
  const party = await (await contributed<Counterparty>('invoicing.counterparty', answer.counterparty.module))?.details(answer.counterparty.id) ?? null
  return party ? { answer, party } : null
}

type Drafted = Awaited<ReturnType<typeof ownedLines>>[number]

/**
 * Bill or invoice on the gross (ruling 11): VAT that turns what is owed round raises the other document, its
 * lines turned too; a gross of nothing is an invoice, the theatre's VAT invoice, closed on issue (ruling 23).
 */
function onGross(direction: 'in' | 'out', lines: Drafted[]): { direction: 'in' | 'out', lines: Drafted[] } {
  const gross = lines.reduce((n, l) => n + l.netMinor + l.taxMinor, 0)
  if (gross > 0 || (gross === 0 && direction === 'out')) return { direction, lines }
  const turned = lines.map(l => ({ ...l, unitMinor: -l.unitMinor, netMinor: -l.netMinor, taxMinor: -l.taxMinor }))
  return { direction: direction === 'in' ? 'out' : 'in', lines: turned }
}

/** An invoice takes the default series, and is not raised without one; a bill takes none. */
async function placedIn(drafted: { direction: 'in' | 'out', lines: Drafted[] }) {
  if (drafted.direction === 'in') return { ...drafted, series: null }
  const series = await defaultSeries('invoice')
  return series ? { ...drafted, series } : null
}

/** I-19: a draft invoice, or bill, for the owner's record, once; nothing when the owner has nothing to invoice. */
export async function raiseFrom(unit: UnitView, module: string, sourceType: string, sourceId: string): Promise<string | null> {
  const found = await ownerAnswer(module, sourceType, sourceId)
  if (!found) return null
  const { answer, party } = found
  const terms = await partyTerms(answer.counterparty.module, answer.counterparty.id)
  const placed = await placedIn(onGross(answer.direction, await ownedLines(answer, terms.defaultTaxCode)))
  if (!placed) return null
  const { direction, lines, series } = placed
  const net = lines.reduce((n, l) => n + l.netMinor, 0)
  const tax = lines.reduce((n, l) => n + l.taxMinor, 0)
  const id = newId('ivc')
  const at = nowMs()
  // A bill takes no series or reminders, and is dated the day it is raised; its supplier's number is the owner's reference.
  const bill = direction === 'in'
  const reference = (bill ? '' : terms.standingReference) || answer.reference || ''
  unit.add({
    sql: `INSERT INTO invoicing_invoices (id, direction, kind, series_id, party_module, party_id, bill_to_name, bill_to_address, bill_to_email, tax_number, reference, number, issue_on,
      currency, net_minor, tax_minor, total_minor, state, reminders_on, source_module, source_type, source_id, owner_module, created_at, updated_at)
      VALUES (?, ?, 'invoice', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?, ?, ?, ?, ?, ?)`,
    params: [id, direction, series?.id ?? null, answer.counterparty.module, answer.counterparty.id, party.name, party.address, party.email, party.taxNumber ?? '', reference,
      bill ? answer.reference || null : null, bill ? await today() : null, await useSetting('core.locale.currency'), net, tax, net + tax, !bill && terms.sendReminders ? 1 : 0, module, sourceType, sourceId, module, at, at],
  })
  unit.insertSet(lineTable, lines.map(l => ({ invoiceId: id, ...l, accountId: null, performanceId: null, budgetLineId: null, budgetRequestId: null })))
  unit.audit({ action: 'create', record: ['invoicing.invoice', id], detail: { raisedBy: module, sourceType, direction, totalMinor: net + tax } })
  return id
}

// Not issued: a draft, or a raised bill still waiting for approval, which has posted nothing.
const UNISSUED = "(state = 'draft' OR (direction = 'in' AND state = 'submitted'))"

/** The owner withdrew its record: what it raised goes unless issued, which a person credits instead. */
export async function withdrawRaised(unit: UnitView, module: string, sourceType: string, sourceId: string): Promise<number> {
  const docs = await all<{ id: string }>(`SELECT id FROM invoicing_invoices WHERE source_module = ? AND source_type = ? AND source_id = ? AND kind = 'invoice' AND ${UNISSUED}`, module, sourceType, sourceId)
  for (const { id } of docs) {
    unit.add({ sql: `DELETE FROM invoicing_lines WHERE invoice_id IN (SELECT id FROM invoicing_invoices WHERE id = ? AND ${UNISSUED})`, params: [id] })
    unit.add({ sql: `DELETE FROM invoicing_invoices WHERE id = ? AND ${UNISSUED}`, params: [id] })
    unit.audit({ action: 'delete', record: ['invoicing.invoice', id], detail: { withdrawnBy: module, sourceType } })
  }
  return docs.length
}

type Owned = Pick<Line, 'ownerKey' | 'netMinor' | 'taxCode' | 'taxMinor'>

/** I-36: what an owner's entries for a line total: minus its net on issuing an invoice, plus it on approving a bill, reversed on credit. */
const SIGNS = { out: { issue: -1, approve: -1, credit: 1 }, in: { issue: 1, approve: 1, credit: -1 } } as const

/** I-36 to I-38: the owner's entries for each owned line, carrying the line's VAT, signed for the action. */
export async function ownerEntries(unit: UnitView, invoice: Pick<Invoice, 'direction' | 'sourceModule' | 'sourceType' | 'sourceId'>, lines: Owned[], action: OwnedPosting['action']): Promise<EntryInput[]> {
  const owned = lines.filter(l => l.ownerKey && l.netMinor)
  if (!owned.length) return []
  const owner = await contributed<LineOwner>('invoicing.line-owner', invoice.sourceModule ?? '')
  if (!owner) refuse('invoicing.owner.off', `These lines belong to ${invoice.sourceModule}, which is switched off.`, { status: 409, remedy: `Switch ${invoice.sourceModule} back on first.` })
  const sign = SIGNS[invoice.direction][action]
  const out: EntryInput[] = []
  for (const l of owned) {
    const amountMinor = sign * l.netMinor
    const entries = await owner!.entries(unit, { sourceType: invoice.sourceType!, sourceId: invoice.sourceId!, key: l.ownerKey!, netMinor: l.netMinor, amountMinor, action })
    if (!entries.length || entries.reduce((n, e) => n + e.amountMinor, 0) !== amountMinor) throw new Error(`Line owner ${invoice.sourceModule} answered entries that do not total the line's net`)
    // The line's VAT rides on an entry signed like its net: the ledger refuses tax signed unlike its entry.
    const taxed = Math.max(0, entries.findIndex(e => Math.sign(e.amountMinor) === Math.sign(amountMinor)))
    out.push(...entries.map((e, i) => ({ ...e, forModule: invoice.sourceModule!, ...(i === taxed ? { taxCode: l.taxCode, taxMinor: sign * l.taxMinor } : {}) })))
  }
  return out
}

/**
 * I-44 with ruling R6: the document's VAT on its own side's account, signed for the posting; an owner's
 * deduction line is the other side's supply, so its VAT goes to the other account (a bar tab on a bill is a sale).
 */
export function vatEntries(direction: 'out' | 'in', lines: Pick<Line, 'taxMinor'>[], sign: 1 | -1): EntryInput[] {
  const own = lines.reduce((n, l) => n + Math.max(0, l.taxMinor), 0)
  const deducted = lines.reduce((n, l) => n + Math.min(0, l.taxMinor), 0)
  const [ownKey, otherKey] = direction === 'in' ? ['finance.vat-input', 'finance.vat-output'] : ['finance.vat-output', 'finance.vat-input']
  return ([[ownKey, own], [otherKey, deducted]] as const).filter(([, tax]) => tax).map(([key, tax]) => ({ account: { key }, amountMinor: sign * tax, forModule: 'finance' }))
}

/** I-19: a raised draft whose owner has nothing left to invoice is refused; an owner switched off is refused on posting. */
export async function refuseWithdrawn(invoice: Pick<Invoice, 'sourceModule' | 'sourceType' | 'sourceId'>): Promise<void> {
  const owner = invoice.sourceModule ? await contributed<LineOwner>('invoicing.line-owner', invoice.sourceModule) : null
  if (owner && !(await owner.lines(invoice.sourceType!, invoice.sourceId!))?.lines.length)
    refuse('invoicing.owner.withdrawn', `${invoice.sourceModule} no longer has anything to invoice for this.`, { status: 409, remedy: 'Delete this draft.' })
}
