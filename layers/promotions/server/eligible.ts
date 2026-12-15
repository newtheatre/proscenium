// Whether a promotion may be had: when it runs, who may have it, and how many of its uses are
// left, given back or taken by this buyer. Pricing (promotions.ts) asks; nothing here writes.
import { sql } from 'drizzle-orm'
import { all, inAccountScope, refuse, requirements, theatreTimeZone, useDb } from '#kit'
import type { PricingInput } from '#modules/payments'
import type { PromotionTarget } from './points/target'
import { inSchedule, parseSchedule } from './schedule'

export const CODE_FIELDS = { promoCode: 'invalid' }
export const PER_PERSON = { code: 'promotions.code.per-person', reason: 'You have already had this offer as many times as it allows.', remedy: 'Book without it.' }

interface WhoFor { requirement_refs: string | null, max_per_person: number | null }

export const refsOf = (r: Pick<WhoFor, 'requirement_refs'>): string[] => r.requirement_refs ? JSON.parse(r.requirement_refs) as string[] : []

/** The tightest of several limits, null where none is set. */
export const least = (...limits: (number | null)[]): number | null => {
  const set = limits.filter((n): n is number => n !== null)
  return set.length ? Math.min(...set) : null
}

/**
 * Whether a promotion's days and times allow it at a moment, in the theatre's time zone. Before
 * setup has set the zone, a promotion with a schedule does not run; one without runs as its dates allow.
 */
export async function runsNow(at: number): Promise<(row: { schedule: string | null }) => boolean> {
  const zone = await theatreTimeZone().catch(() => null)
  return (row) => {
    const schedule = parseSchedule(row.schedule)
    if (!schedule) return true
    return zone !== null && inSchedule(schedule, at, zone)
  }
}

/**
 * Whether the buyer may have a promotion: one for some people, or limited per person, needs to
 * know who is buying ('sign-in'); one for some people needs one of its requirements met.
 */
export async function forBuyer(row: WhoFor, buyer: string | null): Promise<'yes' | 'sign-in' | 'not-met'> {
  const refs = refsOf(row)
  if (!refs.length && row.max_per_person === null) return 'yes'
  if (!buyer) return 'sign-in'
  if (!refs.length) return 'yes'
  const answers = await requirements.check({ accounts: [buyer], refs, whenUnavailable: 'not-met' })
  return answers.some(a => a.verdict === 'met' && !a.unavailable) ? 'yes' : 'not-met'
}

/** Refuses a typed code that is not for this buyer, saying whether to sign in or who it is for. */
export async function refuseUnlessForBuyer(row: WhoFor, input: PricingInput): Promise<void> {
  const verdict = await forBuyer(row, input.buyer ?? null)
  if (verdict === 'sign-in') {
    refuse('promotions.code.sign-in', input.channel === 'online' ? 'Sign in to use that code.' : 'That code can only be used online, signed in.', { status: 422, remedy: 'It is for particular people, or limited per person, so we need to know who you are.', fields: CODE_FIELDS })
  }
  if (verdict === 'not-met') {
    const described = await requirements.describe(refsOf(row))
    const labels = refsOf(row).map(r => described[r]?.label).filter(Boolean).join(', ')
    refuse('promotions.code.not-for-you', `That code is only for: ${labels}.`, { status: 422, fields: CODE_FIELDS })
  }
}

/** Live savings whose line has since been let go (a seat released), by promotion and code, so their uses are counted as given back. */
export async function staleOf(promotionIds: string[], kinds: Map<string, PromotionTarget>): Promise<{ ids: string[], byPromotion: Map<string, number>, byCode: Map<string, number> }> {
  const out = { ids: [] as string[], byPromotion: new Map<string, number>(), byCode: new Map<string, number>() }
  if (!promotionIds.length) return out
  const rows = await all<{ id: string, promotion_id: string, code_id: string | null, kind: string, ref: string, uses: number }>(
    `SELECT r.id, r.promotion_id, r.code_id, r.kind, r.ref, r.uses FROM promotions_redemptions r JOIN promotions_promotions p ON p.id = r.promotion_id
      LEFT JOIN promotions_codes c ON c.id = r.code_id
      WHERE r.state = 'live' AND r.uses > 0 AND (p.max_uses IS NOT NULL OR c.max_uses IS NOT NULL OR p.max_per_person IS NOT NULL) AND r.promotion_id IN (SELECT value FROM json_each(?))`, JSON.stringify(promotionIds))
  for (const kind of new Set(rows.map(r => r.kind))) {
    const target = kinds.get(kind)
    if (!target) continue
    const mine = rows.filter(r => r.kind === kind)
    const live = await target.live([...new Set(mine.map(r => r.ref))])
    for (const r of mine.filter(r => !live.has(r.ref))) {
      out.ids.push(r.id)
      out.byPromotion.set(r.promotion_id, (out.byPromotion.get(r.promotion_id) ?? 0) + r.uses)
      if (r.code_id) out.byCode.set(r.code_id, (out.byCode.get(r.code_id) ?? 0) + r.uses)
    }
  }
  return out
}

/** The buyer's live uses of each of these promotions, leaving out those already given back. */
export async function personUses(promotionIds: string[], buyer: string | null, stale: string[]): Promise<Map<string, number>> {
  if (!buyer || !promotionIds.length) return new Map()
  const rows = await useDb().all<{ promotion_id: string, n: number }>(sql`SELECT promotion_id, sum(uses) AS n FROM promotions_redemptions
    WHERE state = 'live' AND ${inAccountScope('account_id', buyer)} AND promotion_id IN (SELECT value FROM json_each(${JSON.stringify(promotionIds)}))
      AND id NOT IN (SELECT value FROM json_each(${JSON.stringify(stale)})) GROUP BY promotion_id`)
  return new Map(rows.map(r => [r.promotion_id, r.n]))
}
