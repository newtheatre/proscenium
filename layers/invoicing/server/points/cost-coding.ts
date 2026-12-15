// Contract for invoicing.cost-coding (IE-24): charging a bill line to a budget line, from the module
// that holds budgets. A check warns and never blocks; fulfil writes in the approving unit.
import type { UnitView } from '#kit'

export interface CostCoding {
  /** Lines a bill may be charged to, with the approved spending requests still open on each. */
  lines: () => Promise<CodingLine[]>
  check: (lineId: string, spend: { amountMinor: number, requestId?: string | null }) => Promise<CodingCheck>
  fulfil: (unit: UnitView, requestId: string, by: { module: string, type: string, id: string, amountMinor: number }) => Promise<void>
}

export interface CodingLine { id: string, name: string, budgetName: string, remainingMinor: number, requests: { id: string, description: string, remainingMinor: number }[] }
export type CodingCheck = { offered: false } | { offered: true, requestOpen: boolean, lineName: string, budgetName: string, remainingMinor: number, overByMinor: number }
