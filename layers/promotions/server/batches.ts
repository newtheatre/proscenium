// Batches of single-use codes (unified promotions design, slice 6): a code promotion's codes made
// together, such as one per flyer, each good for one use. The form's own codes never touch them.
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { all, first, newId, nowMs, refuse, type UnitView } from '#kit'
import { codes as codesTable } from './db/schema'

// No 0, O, 1 or I, which read as each other; 32 letters, so the low five bits of a byte pick one evenly.
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
const LENGTH = 8 // not-policy: about a trillion codes, too many to guess at the form's rate limit

export const batchInput = z.object({
  count: z.number().int().min(1).max(1000), // not-policy: one print run's worth in one go
  prefix: z.string().trim().max(12).regex(/^[A-Za-z0-9]*$/, 'Letters and numbers only.').optional(), // not-policy: leaves the code short enough to type
}).strict()
export type BatchInput = z.infer<typeof batchInput>

/** `left`: codes in it that can still be used. */
export interface CodeBatch { id: string, prefix: string | null, count: number, used: number, left: number, createdAt: number }

const randomCode = (prefix: string) => {
  const bytes = crypto.getRandomValues(new Uint8Array(LENGTH))
  return `${prefix ? `${prefix}-` : ''}${[...bytes].map(b => LETTERS[b & 31]).join('')}`
}

/** Makes a batch of codes for a code promotion, each for one use; returns the batch's id. Reads first, then writes into the unit. */
export async function makeBatch(unit: UnitView, promotionId: string, input: BatchInput, trigger?: string): Promise<string> {
  const kind = trigger ?? (await first<{ trigger: string }>('SELECT trigger FROM promotions_promotions WHERE id = ?', promotionId))?.trigger
  if (!kind) refuse('promotions.promotion.not-found', 'There is no such promotion.', { status: 404 })
  if (kind !== 'code') refuse('promotions.batch.not-code', 'Only a promotion started by a code can have a batch of codes.', { status: 422, fields: { count: 'Make it a code promotion first.' } })
  const prefix = (input.prefix ?? '').toUpperCase()
  const made = new Set<string>()
  // A clash with a code already in use is so unlikely that a second draw settles it.
  for (let round = 0; round < 3 && made.size < input.count; round++) { // not-policy: draws before giving up
    const drawn = Array.from({ length: input.count - made.size }, () => randomCode(prefix)).filter(c => !made.has(c))
    const taken = new Set((await all<{ code: string }>('SELECT code FROM promotions_codes WHERE code IN (SELECT value FROM json_each(?))', JSON.stringify(drawn))).map(r => r.code))
    for (const code of drawn) if (!taken.has(code)) made.add(code)
  }
  if (made.size < input.count) refuse('promotions.batch.clash', 'Too many of those codes are taken. Try another prefix.', { status: 409, fields: { prefix: 'Try another.' } })
  const batchId = newId('prba')
  const at = nowMs()
  unit.insertSet(codesTable, [...made].map(code => ({ promotionId, code, maxUses: 1, batchId, note: null, createdAt: at, updatedAt: at })))
  unit.audit({ action: 'update', record: ['promotions.promotion', promotionId], detail: { batch: batchId, codes: made.size } })
  return batchId
}

/** Each promotion's batches, with how many of their codes have been used and how many can still be. */
export async function batchesOf(): Promise<Map<string, CodeBatch[]>> {
  const rows = await all<{ promotion_id: string, batch_id: string, code: string, n: number, used: number, left_ok: number, created_at: number }>(
    `SELECT promotion_id, batch_id, min(code) AS code, count(*) AS n, sum(used > 0) AS used, sum(active = 1 AND (max_uses IS NULL OR used < max_uses)) AS left_ok, min(created_at) AS created_at
      FROM promotions_codes WHERE batch_id IS NOT NULL GROUP BY promotion_id, batch_id ORDER BY created_at`)
  const out = new Map<string, CodeBatch[]>()
  for (const r of rows) {
    const prefix = r.code.includes('-') ? r.code.slice(0, r.code.lastIndexOf('-')) : null
    out.set(r.promotion_id, [...out.get(r.promotion_id) ?? [], { id: r.batch_id, prefix, count: r.n, used: r.used, left: r.left_ok, createdAt: r.created_at }])
  }
  return out
}

/** A batch's codes, for printing or a mail merge; refused when the batch is not this promotion's. */
export async function batchCodes(promotionId: string, batchId: string): Promise<string[]> {
  const rows = await all<{ code: string }>('SELECT code FROM promotions_codes WHERE promotion_id = ? AND batch_id = ? ORDER BY created_at, code', promotionId, batchId)
  if (!rows.length) refuse('promotions.batch.not-found', 'There is no such batch of codes.', { status: 404 })
  return rows.map(r => r.code)
}

/** Retires a batch's codes: sales they were used on keep their prices. */
export function retireBatch(unit: UnitView, promotionId: string, batchId: string): void {
  unit.add(sql`UPDATE promotions_codes SET active = 0, updated_at = ${nowMs()} WHERE promotion_id = ${promotionId} AND batch_id = ${batchId} AND active = 1`)
  unit.audit({ action: 'state', record: ['promotions.promotion', promotionId], detail: { batch: batchId, active: false } })
}
