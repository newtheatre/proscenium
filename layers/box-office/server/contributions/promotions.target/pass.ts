// Passes sold, as a kind of item a promotion can apply to or require (promotions.target; the unified
// promotions design: pass sales are promotable, a pass's entries never). A promotion can be narrowed
// to a pass type and one of its prices. A saving stands while the pass's sale line and order do.
import { all, first, refuse } from '#kit'

type Scope = Record<string, string>
const FIELDS = ['passTypeId', 'passPriceId'] as const

const wrong = (field: string, reason: string): never => refuse('box-office.promotion.scope', reason, { status: 422, fields: { [field]: 'Choose another.' } })

export default {
  label: 'box-office.promotions.passes',
  module: 'box-office',
  order: 15, // not-policy: after tickets

  async fields() {
    const [types, prices] = await Promise.all([
      all<{ id: string, name: string }>('SELECT id, name FROM box_office_pass_types WHERE active = 1 ORDER BY lower(name), id'),
      all<{ id: string, name: string, pass_type_id: string }>('SELECT id, name, pass_type_id FROM box_office_pass_prices WHERE active = 1 ORDER BY sort, name'),
    ])
    return [
      { id: 'passTypeId', label: 'box-office.promotions.pass-type', options: types.map(t => ({ value: t.id, label: t.name })) },
      { id: 'passPriceId', label: 'box-office.promotions.pass-price', parent: 'passTypeId', needsParent: true, options: prices.map(p => ({ value: p.id, label: p.name, parent: p.pass_type_id })) },
    ]
  },

  async check(typed: Scope): Promise<Scope> {
    const scope: Scope = {}
    for (const f of FIELDS) if (typed[f]) scope[f] = typed[f]!
    // A price is its pass type's, so it names the type too.
    if (scope.passPriceId) {
      const price = await first<{ pass_type_id: string }>('SELECT pass_type_id FROM box_office_pass_prices WHERE id = ?', scope.passPriceId)
      if (!price) wrong('passPriceId', 'There is no such price.')
      if (scope.passTypeId && price!.pass_type_id !== scope.passTypeId) wrong('passPriceId', 'That price is not of that pass.')
      scope.passTypeId = price!.pass_type_id
    }
    if (scope.passTypeId && !await first('SELECT 1 FROM box_office_pass_types WHERE id = ?', scope.passTypeId)) wrong('passTypeId', 'There is no such pass.')
    return scope
  },

  async describe(scope: Scope): Promise<string | null> {
    const name = async (table: string, id: string | undefined) => id ? (await first<{ name: string }>(`SELECT name FROM ${table} WHERE id = ?`, id))?.name : null
    const words = [await name('box_office_pass_types', scope.passTypeId), await name('box_office_pass_prices', scope.passPriceId)].filter(Boolean)
    return words.length ? words.join(', ') : null
  },

  matches(scope: Scope, facts: Record<string, unknown>): boolean {
    return FIELDS.every(f => !scope[f] || scope[f] === facts[f])
  },

  // A basket that lapsed or an order cancelled leaves its pass line as it was, so the order says.
  async live(refs: string[]): Promise<Set<string>> {
    const rows = await all<{ id: string }>(`SELECT l.id FROM box_office_order_lines l JOIN box_office_orders o ON o.id = l.order_id
      WHERE l.kind = 'pass_sale' AND l.state = 'live' AND o.state NOT IN ('expired', 'cancelled') AND l.id IN (SELECT value FROM json_each(?))`, JSON.stringify(refs))
    return new Set(rows.map(r => r.id))
  },
}
