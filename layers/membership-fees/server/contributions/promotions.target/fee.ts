// Membership fees, as a kind of item a promotion can apply to (promotions.target; the unified
// promotions design, slice 6). A promotion can be narrowed to a scheme that charges a fee, and to
// joining or renewing. A saving stands while its charge is not void: an application that lapses gives its use back.
import { all, first, refuse, wordsFrom } from '#kit'
import en from '../../../i18n/en-GB.json'

type Scope = Record<string, string>
const FIELDS = ['schemeId', 'kind'] as const
const KINDS = ['join', 'renew']

const t = wordsFrom(en)
const wrong = (field: string, reason: string): never => refuse('membership-fees.promotion.scope', reason, { status: 422, fields: { [field]: 'Choose another.' } })

export default {
  label: 'membership-fees.promotions.fees',
  module: 'membership-fees',
  order: 30, // not-policy: after tickets, passes and the bar

  async fields() {
    const schemes = await all<{ id: string, name: string }>("SELECT id, name FROM membership_schemes WHERE requires_payment = 1 AND state <> 'archived' ORDER BY lower(name), id")
    return [
      { id: 'schemeId', label: 'membership-fees.promotions.scheme', options: schemes.map(s => ({ value: s.id, label: s.name })) },
      { id: 'kind', label: 'membership-fees.promotions.kind', options: KINDS.map(k => ({ value: k, label: t(`membership-fees.promotions.kind.${k}`) })) },
    ]
  },

  async check(typed: Scope): Promise<Scope> {
    const scope: Scope = {}
    for (const f of FIELDS) if (typed[f]) scope[f] = typed[f]!
    if (scope.schemeId && !await first('SELECT 1 FROM membership_schemes WHERE id = ? AND requires_payment = 1', scope.schemeId)) wrong('schemeId', 'There is no such scheme with a fee.')
    if (scope.kind && !KINDS.includes(scope.kind)) wrong('kind', 'A fee is for joining or renewing.')
    return scope
  },

  async describe(scope: Scope): Promise<string | null> {
    const scheme = scope.schemeId ? (await first<{ name: string }>('SELECT name FROM membership_schemes WHERE id = ?', scope.schemeId))?.name : null
    const words = [scheme, scope.kind ? t(`membership-fees.promotions.kind.${scope.kind}`) : null].filter(Boolean)
    return words.length ? words.join(', ') : null
  },

  matches(scope: Scope, facts: Record<string, unknown>): boolean {
    return FIELDS.every(f => !scope[f] || scope[f] === facts[f])
  },

  async live(refs: string[]): Promise<Set<string>> {
    const rows = await all<{ id: string }>("SELECT id FROM membership_fees_charges WHERE state <> 'void' AND id IN (SELECT value FROM json_each(?))", JSON.stringify(refs))
    return new Set(rows.map(r => r.id))
  },
}
