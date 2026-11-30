// What an owner module's records took, by the payment-method account the money came through: each
// settled part shared over its intent's succeeded attempts by their amounts (a split payment has
// several), less each refund that went back, by the account it went back to.
import { useDb } from '#kit'
import { sql, type SQL } from 'drizzle-orm'

export interface MethodTaking { accountId: string, label: string, currency: string, takenMinor: number, refundedMinor: number }

/** Shares an amount by weights, the pennies left by rounding going to the largest weight. */
function share(amountMinor: number, weights: readonly { key: string, weight: number }[]): Map<string, number> {
  const total = weights.reduce((sum, w) => sum + w.weight, 0)
  const out = new Map<string, number>()
  if (!total) return out
  let given = 0
  for (const w of weights) {
    const part = Math.floor(amountMinor * w.weight / total)
    out.set(w.key, (out.get(w.key) ?? 0) + part)
    given += part
  }
  const largest = weights.reduce((best, w) => w.weight > best.weight ? w : best)
  out.set(largest.key, out.get(largest.key)! + amountMinor - given)
  return out
}

/**
 * `records` is a subquery of the owner's record ids. With `from` and `to` (instants, `to` exclusive)
 * only parts settled, and refunds that went back, in that window count.
 */
export async function methodTakings(module: string, records: SQL | null, window: { from: number, to: number } | null = null): Promise<MethodTaking[]> {
  const scoped = records ? sql` AND p.owner_record IN (${records})` : sql``
  const settled = window ? sql` AND p.settled_at >= ${window.from} AND p.settled_at < ${window.to}` : sql``
  const parts = await useDb().all<{ id: string, intent_id: string, amount_minor: number, currency: string }>(sql`
    SELECT p.id, p.intent_id, p.amount_minor, i.currency FROM payments_intent_parts p JOIN payments_intents i ON i.id = p.intent_id
     WHERE p.owner_module = ${module} AND p.settled_at IS NOT NULL${scoped}${settled}`)
  const attempts = await useDb().all<{ intent_id: string, account_id: string, amount_minor: number }>(sql`
    SELECT t.intent_id, t.provider_account_id AS account_id, t.amount_minor FROM payments_attempts t
     WHERE t.state = 'succeeded' AND t.intent_id IN (SELECT p.intent_id FROM payments_intent_parts p WHERE p.owner_module = ${module} AND p.settled_at IS NOT NULL${scoped}${settled})
     ORDER BY t.started_at, t.id`)
  const back = window ? sql` AND r.updated_at >= ${window.from} AND r.updated_at < ${window.to}` : sql``
  const refunds = await useDb().all<{ account_id: string, currency: string, amount: number }>(sql`
    SELECT t.provider_account_id AS account_id, i.currency, sum(r.amount_minor) AS amount
      FROM payments_refunds r JOIN payments_intent_parts p ON p.id = r.part_id JOIN payments_attempts t ON t.id = r.attempt_id JOIN payments_intents i ON i.id = p.intent_id
     WHERE r.state = 'succeeded' AND p.owner_module = ${module}${scoped}${back} GROUP BY t.provider_account_id, i.currency`)
  const labels = new Map((await useDb().all<{ id: string, label: string }>(sql`SELECT id, label FROM payments_provider_accounts`)).map(a => [a.id, a.label]))

  const rows = new Map<string, MethodTaking>()
  const row = (accountId: string, currency: string) => {
    const key = `${accountId}\u0000${currency}`
    if (!rows.has(key)) rows.set(key, { accountId, label: labels.get(accountId) ?? accountId, currency, takenMinor: 0, refundedMinor: 0 })
    return rows.get(key)!
  }
  for (const part of parts) {
    const paid = attempts.filter(a => a.intent_id === part.intent_id).map(a => ({ key: a.account_id, weight: a.amount_minor }))
    for (const [accountId, amount] of share(part.amount_minor, paid)) row(accountId, part.currency).takenMinor += amount
  }
  for (const r of refunds) row(r.account_id, r.currency).refundedMinor += Number(r.amount)
  return [...rows.values()].sort((a, b) => a.label.localeCompare(b.label) || a.accountId.localeCompare(b.accountId))
}
