// PD-27 (C-75): each secured licence's billing wording on the public production page, under the credits,
// in licence order. Read live, so a corrected wording or a licence that lapses shows at once.
import { all } from '#kit'
import type { ProductionPublicLines } from '#modules/core'

export default {
  async read(productionId: string) {
    const rows = await all<{ text: string, sort: number }>(
      `SELECT billing_wording AS text, sort FROM productions_licences
       WHERE production_id = ? AND state IN ('granted', 'not-needed', 'held-by-company') AND billing_wording IS NOT NULL ORDER BY sort, created_at`, productionId)
    return rows.map(r => ({ text: r.text, placement: 'credits' as const, order: r.sort }))
  },
} satisfies ProductionPublicLines
