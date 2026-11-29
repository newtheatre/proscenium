// Budget lines on bill lines (IE-24) through invoicing.cost-coding: offered on the editor, checked as
// a bill is written (an unknown line refuses, going over only warns), and requests fulfilled on approval.
import { refuse, usePoint, type UnitView } from '#kit'
import type { Line } from './invoices'
import type { CodingCheck, CodingLine, CostCoding } from './points/cost-coding'

async function coding(): Promise<CostCoding | null> {
  return (await usePoint<CostCoding>('invoicing.cost-coding'))[0]?.value ?? null
}

/** The budget lines the editor offers; empty while no module answers the point. */
export async function budgetLineChoices(): Promise<CodingLine[]> {
  return await (await coding())?.lines() ?? []
}

type Coded = Pick<Line, 'netMinor' | 'budgetLineId' | 'budgetRequestId'>
const at = (position: number, field: string) => ({ [`lines.${position}.${field}`]: `invoicing.bill.${field === 'budgetLineId' ? 'budget-line' : 'budget-request'}` })

/** Refuses a budget line no longer offered, or a request not open on it. */
export async function checkCoding(lines: Coded[]): Promise<void> {
  const coded = lines.map((l, position) => ({ l, position })).filter(({ l }) => l.budgetLineId)
  if (!coded.length) return
  const point = await coding()
  for (const { l, position } of coded) {
    const result = point ? await point.check(l.budgetLineId!, { amountMinor: l.netMinor, requestId: l.budgetRequestId }) : { offered: false as const }
    if (!result.offered) refuse('invoicing.bill.budget-line', 'Choose a spending line of an approved budget.', { status: 422, fields: at(position, 'budgetLineId') }) // not-policy: HTTP status
    if (l.budgetRequestId && !result.requestOpen) refuse('invoicing.bill.budget-request', 'That spending request is not open on this line.', { status: 422, fields: at(position, 'budgetRequestId') }) // not-policy: HTTP status
  }
}

/** What each coded line would do to its budget line, for the editor and the approver; never blocks. */
export async function codingWarnings(lines: (Coded & { position: number })[]): Promise<{ position: number, lineName: string, budgetName: string, overByMinor: number }[]> {
  const point = await coding()
  if (!point) return []
  const out = []
  for (const l of lines.filter(x => x.budgetLineId)) {
    const result: CodingCheck = await point.check(l.budgetLineId!, { amountMinor: l.netMinor, requestId: l.budgetRequestId })
    if (result.offered && result.overByMinor > 0) out.push({ position: l.position, lineName: result.lineName, budgetName: result.budgetName, overByMinor: result.overByMinor })
  }
  return out
}

/** On approval, each line naming a request fulfils it by its net, in the same unit. */
export async function fulfilRequests(unit: UnitView, billId: string, lines: Coded[]): Promise<void> {
  const named = lines.filter(l => l.budgetRequestId && l.netMinor)
  if (!named.length) return
  const point = await coding()
  for (const l of named) await point?.fulfil(unit, l.budgetRequestId!, { module: 'invoicing', type: 'invoicing.invoice', id: billId, amountMinor: l.netMinor })
}
