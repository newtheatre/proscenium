// Batches of single-use codes on the promotion form: what the server lists and what a new batch asks for.

/** A batch of single-use codes as the server lists it; `left` is how many can still be used. */
export interface PromotionCodeBatch { id: string, prefix: string | null, count: number, used: number, left: number, createdAt: number }
/** A batch being asked for: how many codes, and the letters before each. */
export interface PromotionBatchForm { count: number | null, prefix: string }
/** The most codes one batch makes, as the server allows. */
export const BATCH_MOST = 1000 // not-policy: the server's own ceiling
export const blankBatch = (): PromotionBatchForm => ({ count: 100, prefix: '' }) // not-policy: a first guess at one print run of flyers
/** A batch as the server takes it: the prefix left out when there is none. */
export function batchBody(b: PromotionBatchForm): { count: number, prefix?: string } {
  const prefix = b.prefix.trim()
  return prefix ? { count: b.count ?? 0, prefix } : { count: b.count ?? 0 }
}
