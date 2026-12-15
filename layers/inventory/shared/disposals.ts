// Disposals (part 2, inventory_disposals; D1 to D5): what proposing, deciding and the queue send and read.
import { z } from 'zod'
import { DISPOSAL_METHODS, type DisposalMethod, type DisposalState } from './states'

const words = (max: number) => z.string().trim().max(max).nullish().transform(v => v || null)

export const proposeInput = z.object({
  quantity: z.number().int().min(1).default(1),
  method: z.enum(DISPOSAL_METHODS),
  recipient: words(120), // not-policy: the column's limit
  policeReference: words(40), // not-policy: the column's limit
})

export const decideInput = z.object({ decision: z.enum(['approved', 'declined']) })

export type ProposeInput = z.infer<typeof proposeInput>

export interface DisposalRow {
  id: string
  itemId: string
  tag: string
  name: string
  department: string
  quantity: number
  tracking: 'individual' | 'counted'
  state: DisposalState
  method: DisposalMethod
  recipient: string | null
  policeReference: string | null
  value: number | null
  currency: string
  proposer: string | null
  proposedAt: number
  /** Whether this reader proposed it: they may mark it done, never approve it (D2). */
  mine: boolean
}

/** An open disposal, with what this reader may do to it. */
export interface ItemDisposal extends DisposalRow { canDecide: boolean, canFinish: boolean }

export interface DisposalList { disposals: ItemDisposal[], approveAbove: number, currency: string }
