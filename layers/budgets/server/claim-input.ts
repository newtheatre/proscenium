// The shapes claim routes take, shared so each route validates the same fields the same way.
import { z } from 'zod'

const id = z.string().max(40) // not-policy: ids are short

const TITLE_MAX = 80 // not-policy: the column's bound

export const claimFields = z.object({
  title: z.string().trim().min(1).max(TITLE_MAX),
  requestId: id.nullable().optional(),
  payRoute: z.enum(['bank-transfer', 'parent-body', 'cash', 'cheque']).optional(),
}).strict()

export const itemFields = z.object({
  spentOn: z.iso.date(),
  description: z.string().trim().min(1).max(200), // not-policy: the column's bound
  supplier: z.string().trim().max(80).nullable().optional(), // not-policy: the column's bound
  amountMinor: z.number().int().positive().max(100_000_000), // not-policy: a sanity bound, a million pounds
  lineId: id.nullable().optional(),
  categoryId: id.nullable().optional(),
  noReceiptReason: z.string().trim().min(1).max(300).nullable().optional(), // not-policy: the column's bound
  // BC-45: a code from Finance and the VAT within the amount, while the theatre is registered.
  taxCode: z.string().max(20).nullable().optional(), // not-policy: a code's length
  taxMinor: z.number().int().min(0).max(100_000_000).nullable().optional(), // not-policy: a sanity bound
}).strict()

export const decisionNote = z.object({
  version: z.number().int().min(0),
  note: z.string().trim().min(1).max(500), // not-policy: the column's bound
}).strict()

export const approval = z.object({
  version: z.number().int().min(0),
  items: z.array(z.object({
    id,
    lineId: id,
    categoryId: id.nullable().optional(),
    approvedMinor: z.number().int().min(0).max(100_000_000), // not-policy: a sanity bound
    partReason: z.string().trim().min(1).max(300).nullable().optional(), // not-policy: the column's bound
  }).strict()).max(200), // not-policy: a sanity bound on one claim's items; none for a second approval
}).strict()

/** A new claim: a title, or its first item, from whose description it is then titled (BC-19). */
export const newClaimFields = claimFields.extend({
  title: claimFields.shape.title.optional(),
  item: itemFields.optional(),
}).strict().refine(v => !!v.title || !!v.item, { path: ['title'], message: 'required' })

/** The title a claim takes from its first item when none was given. */
export const titleFrom = (description: string) => description.slice(0, TITLE_MAX).trim()
