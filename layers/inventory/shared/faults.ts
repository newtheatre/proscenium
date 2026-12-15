// Faults (part 2, inventory_faults; F1 to F4): what the report form and the repair queue send and read.
import { z } from 'zod'
import { id } from './fields'
import type { StillOut } from './inspections'
import { CONDITIONS, type FaultSource, type FaultState } from './states'

const words = (max: number) => z.string().trim().min(1).max(max)

export const reportInput = z.object({
  itemId: id,
  description: words(2000), // not-policy: the column's limit
  unsafe: z.boolean(),
  productionId: id.optional(),
})

export const closeInput = z.discriminatedUnion('outcome', [
  z.object({ outcome: z.literal('repaired'), resolution: words(1000), condition: z.enum(CONDITIONS) }), // not-policy: the column's limit
  z.object({ outcome: z.literal('written-off'), resolution: words(1000) }), // not-policy: the column's limit
])

export const unsafeInput = z.object({ unsafe: z.boolean() })

export const codeInput = z.object({ code: z.string().trim().min(1).max(200) }) // not-policy: shape bound

export type ReportInput = z.infer<typeof reportInput>
export type CloseInput = z.infer<typeof closeInput>

/** The item a report is about, found by its tag or the address on its label. */
export interface ReportedItem { itemId: string, tag: string, name: string, department: string, state: string }

export interface FaultRow {
  id: string
  itemId: string
  tag: string
  name: string
  departmentId: string
  department: string
  state: FaultState
  unsafe: boolean
  description: string
  source: FaultSource
  reportedAt: number
}

export interface FaultList { departments: { id: string, name: string }[], faults: FaultRow[] }

export interface FaultPage {
  fault: FaultRow & {
    resolution: string | null
    reporter: string | null
    closer: string | null
    closedAt: number | null
    loanId: string | null
    inspectionId: string | null
    productionId: string | null
    production: string | null
    itemState: string
  }
  photos: { id: string, url: string, name: string | null }[]
}

export interface ReportResult { faultId: string, canManage: boolean }

export interface CloseResult { restored: boolean, stillOut: StillOut[] }
