// Who owes the theatre what, and for how long (IE-18, rule I-34): open invoices out, a row per party
// with its invoices beneath, the amounts in ageing bands by days past due in the theatre's time zone,
// most overdue first. Bills not yet paid follow, by due date.
import { all, today } from '#kit'
import { daysBetween } from './invoices'

export const BANDS = ['current', '1-30', '31-60', '61-90', 'over-90'] as const
export type Band = typeof BANDS[number]
const LIMITS: [Band, number][] = [['current', 0], ['1-30', 30], ['31-60', 60], ['61-90', 90]] // not-policy: the bands rule I-34 names

export function bandOf(daysOverdue: number): Band {
  return LIMITS.find(([, most]) => daysOverdue <= most)?.[0] ?? 'over-90'
}

export interface Debtor {
  key: string
  name: string
  owedMinor: number
  daysOverdue: number
  bands: Record<Band, number>
  invoices: { id: string, number: string, dueOn: string, owedMinor: number, daysOverdue: number }[]
}

export async function debtors(): Promise<{ currency: string | null, totals: Record<Band, number>, debtors: Debtor[] }> {
  const rows = await all<{ id: string, number: string, partyModule: string | null, partyId: string | null, billToName: string, dueOn: string, owedMinor: number, currency: string }>(
    `SELECT id, number, party_module AS partyModule, party_id AS partyId, bill_to_name AS billToName, due_on AS dueOn, total_minor - allocated_minor AS owedMinor, currency
      FROM invoicing_invoices WHERE direction = 'out' AND kind = 'invoice' AND state = 'open' ORDER BY due_on`)
  const on = await today()
  const empty = () => Object.fromEntries(BANDS.map(b => [b, 0])) as Record<Band, number>
  const totals = empty()
  const byParty = new Map<string, Debtor>()
  for (const r of rows) {
    const daysOverdue = r.dueOn < on ? daysBetween(r.dueOn, on) : 0
    const key = r.partyModule ? `${r.partyModule}:${r.partyId}` : `name:${r.billToName.toLowerCase()}`
    const debtor = byParty.get(key) ?? { key, name: r.billToName, owedMinor: 0, daysOverdue: 0, bands: empty(), invoices: [] }
    const band = bandOf(daysOverdue)
    debtor.owedMinor += r.owedMinor
    debtor.daysOverdue = Math.max(debtor.daysOverdue, daysOverdue)
    debtor.bands[band] += r.owedMinor
    totals[band] += r.owedMinor
    debtor.invoices.push({ id: r.id, number: r.number, dueOn: r.dueOn, owedMinor: r.owedMinor, daysOverdue })
    byParty.set(key, debtor)
  }
  const list = [...byParty.values()].sort((a, b) => b.daysOverdue - a.daysOverdue || b.owedMinor - a.owedMinor)
  return { currency: rows[0]?.currency ?? null, totals, debtors: list }
}

export interface Creditor { id: string, number: string, name: string, dueOn: string, owedMinor: number, daysOverdue: number }

/** We owe (S5's second tab): approved bills not yet paid, soonest due first. */
export async function creditors(): Promise<{ currency: string | null, owedMinor: number, overdueMinor: number, bills: Creditor[] }> {
  const rows = await all<{ id: string, number: string, name: string, dueOn: string, owedMinor: number, currency: string }>(
    `SELECT id, number, bill_to_name AS name, due_on AS dueOn, total_minor - allocated_minor AS owedMinor, currency
      FROM invoicing_invoices WHERE direction = 'in' AND kind = 'invoice' AND state = 'open' ORDER BY due_on, created_at`)
  const on = await today()
  const bills = rows.map(r => ({ id: r.id, number: r.number, name: r.name, dueOn: r.dueOn, owedMinor: r.owedMinor, daysOverdue: r.dueOn < on ? daysBetween(r.dueOn, on) : 0 }))
  return {
    currency: rows[0]?.currency ?? null,
    owedMinor: bills.reduce((n, b) => n + b.owedMinor, 0),
    overdueMinor: bills.filter(b => b.daysOverdue > 0).reduce((n, b) => n + b.owedMinor, 0),
    bills,
  }
}

export interface ParentBodyPayment { id: string, number: string, name: string, paidOn: string, amountMinor: number, reference: string | null }

/** S5's "Paid by the parent body": each payment the parent body made for a bill, newest first, so a society can give the union one list (IE-23). */
export async function paidByParentBody(): Promise<ParentBodyPayment[]> {
  return all<ParentBodyPayment>(
    `SELECT i.id, i.number, i.bill_to_name AS name, d.paid_on AS paidOn, d.amount_minor AS amountMinor, d.reference
      FROM payments_disbursements d JOIN invoicing_invoices i ON i.id = d.owner_record
      WHERE d.owner_module = 'invoicing' AND d.method = 'parent-body' AND d.reverses_id IS NULL
        AND NOT EXISTS (SELECT 1 FROM payments_disbursements r WHERE r.reverses_id = d.id)
      ORDER BY d.paid_on DESC, d.created_at DESC LIMIT 500`) // not-policy: a screen's bound
}
