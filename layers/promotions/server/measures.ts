// Promotions' figures (unified promotions design, slice 6): each promotion's uses and the money it took
// off, on the operating day the saving was given, counting only savings whose item still stands.
import { all, useSetting, type Breakdown, type MeasureQuery, type MeasureRow } from '#kit'
import { dayRule, operatingDayAt, operatingDayBounds } from '#modules/core'
import { targetKinds } from './promotions'

export const PROMOTION: Breakdown = 'promotions.promotion'
export const KEYS: Breakdown[] = ['day', 'month', PROMOTION]
export const ABILITY = 'promotions.promotion.manage'

interface Saving { promotion_id: string, kind: string, ref: string, uses: number, discount_minor: number, created_at: number }

/** Uses, or the money given away, by the asked keys. A promotion knows no performance, so a scope is unsupported. */
export async function sumSavings(query: MeasureQuery, what: 'uses' | 'given'): Promise<{ rows: MeasureRow[] } | 'unsupported'> {
  const rule = await dayRule()
  if (query.scope || !rule) return 'unsupported'
  const only = query.filter ? JSON.stringify(query.filter.values) : null
  const found = await all<Saving>(`SELECT promotion_id, kind, ref, uses, discount_minor, created_at FROM promotions_redemptions
    WHERE state = 'live' AND created_at >= ? AND created_at < ?${only ? ' AND promotion_id IN (SELECT value FROM json_each(?))' : ''}`,
  operatingDayBounds(query.from, rule).start, operatingDayBounds(query.to, rule).end, ...(only ? [only] : []))
  const currency = what === 'given' ? { currency: await useSetting('core.locale.currency') as string } : {}
  const out = new Map<string, MeasureRow>()
  for (const r of await standing(found)) {
    const day = operatingDayAt(r.created_at, rule)
    const known: Record<string, string> = { day, month: day.slice(0, 7), [PROMOTION]: r.promotion_id } // not-policy: YYYY-MM of a YYYY-MM-DD date
    const keys = Object.fromEntries(query.by.map(k => [k, known[k]!]))
    const id = JSON.stringify(keys)
    const row = out.get(id) ?? { keys, value: 0, ...currency }
    row.value += what === 'uses' ? r.uses : r.discount_minor
    out.set(id, row)
  }
  return { rows: [...out.values()] }
}

/** The savings whose item its seller says still stands; a kind whose seller is off cannot say, so its savings stay. */
async function standing(savings: Saving[]): Promise<Saving[]> {
  const kinds = await targetKinds()
  const live = new Map<string, Set<string> | null>()
  for (const kind of new Set(savings.map(s => s.kind))) {
    const target = kinds.get(kind)
    live.set(kind, target ? await target.live([...new Set(savings.filter(s => s.kind === kind).map(s => s.ref))]) : null)
  }
  return savings.filter(s => live.get(s.kind)?.has(s.ref) ?? true)
}
