// Inspections as the screens and routes see them (S7, the item page's Inspections tab): recording a
// result, excusing one item from a kind (N3), and what is due by kind.
import { z } from 'zod'
import { id, localDate, text } from './fields'
import { RESULTS, type CERTIFICATE } from './states'

export type Certificate = typeof CERTIFICATE[number]

// N3: why one item does not take a kind its category carries; codes, so the item's history can keep them.
export const EXCUSE_REASONS = ['not-electrical', 'not-used-for-lifting', 'other'] as const
export type ExcuseReason = typeof EXCUSE_REASONS[number]

export const recordInput = z.object({
  kindId: id,
  doneOn: localDate,
  result: z.enum(RESULTS),
  readings: text(500), // not-policy: as the table's CHECK
  // N5: a contractor's result names the firm, and the kind's requirement does not apply.
  contractor: text(120), // not-policy: as the table's CHECK
  // N9: a correction names the result it replaces.
  supersedesId: id.nullish().transform(v => v ?? null),
  // N5: a holder of inventory.requirement.override records for someone who does not meet the kind's needs.
  override: z.boolean().default(false),
  // N6: what failed, for the fault a fail opens.
  fault: text(2000), // not-policy: as the faults table's description
}).strict()
export type RecordInput = z.infer<typeof recordInput> & { itemId: string }

export const excuseInput = z.object({
  kindId: id,
  applies: z.boolean(),
  reason: z.enum(EXCUSE_REASONS).nullish().transform(v => v ?? null),
}).strict().refine(v => v.applies || !!v.reason, { message: 'Say why it does not apply.', path: ['reason'] })
export type ExcuseInput = z.infer<typeof excuseInput>

/** What is still keeping an item out of service after a pass (F4). */
export type StillOut = { reason: 'fault', id: string } | { reason: 'inspection', id: string, kind: string } | { reason: 'by-hand' }

export interface RecordResult { inspectionId: string, restored: boolean, stillOut: StillOut[] }

export interface InspectionRow {
  id: string
  kindId: string
  kind: string
  doneOn: string
  result: typeof RESULTS[number]
  readings: string | null
  contractor: string | null
  nextDueOn: string | null
  superseded: boolean
  supersedesId: string | null
  certificate: { url: string, name: string | null } | null
}

/** One applying due on the inspections list (S7); a null date after a fail means retest now. */
export interface DueRow {
  itemId: string
  tag: string
  name: string
  department: string
  kindId: string
  kind: string
  nextDueOn: string | null
  failed: boolean
  blocks: boolean
}

export interface DueList { today: string, dueBy: string, dues: DueRow[], kinds: { id: string, name: string, contractorAllowed: boolean, certificate: Certificate }[] }

/** A scanned item in a session (INV-29): its due for the session's kind, and what the kind needs of the inspector (N5). */
export interface SessionItem {
  itemId: string
  tag: string
  name: string
  nextDueOn: string | null
  lastResult: typeof RESULTS[number] | null
  needs: { ref: string, label: string, met: boolean }[]
  canOverride: boolean
}
