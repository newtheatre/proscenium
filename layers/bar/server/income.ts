// Bar income for the ledger (tab 4, BAR-22, BAR-60): what sale lines take, by category's income
// account and tax code, with the production and performance of the opening each sale was made in.
import { all } from '#kit'
import { defaultTaxCode } from '#modules/finance'
import type { OwnerEntry } from '#modules/payments'

const INCOME = { key: 'bar.income' }

/** Credits, VAT included, for the sales a condition on `s` picks out. */
export async function incomeOf(salesWhere: string, ...params: unknown[]): Promise<OwnerEntry[]> {
  const rows = await all<{ account: string | null, code: string, amount: number, performance_id: string | null, production_id: string | null }>(
    `SELECT c.income_account_id AS account, coalesce(p.tax_code, ?) AS code, o.performance_id, f.production_id, sum(l.amount_minor) AS amount
       FROM bar_sale_lines l JOIN bar_sales s ON s.id = l.sale_id JOIN bar_openings o ON o.id = s.opening_id LEFT JOIN core_performances f ON f.id = o.performance_id
       JOIN bar_variants v ON v.id = l.variant_id JOIN bar_products p ON p.id = v.product_id JOIN bar_categories c ON c.id = p.category_id
      WHERE ${salesWhere} GROUP BY c.income_account_id, code, o.performance_id, f.production_id ORDER BY c.income_account_id, code, o.performance_id`,
    await defaultTaxCode(), ...params,
  )
  return rows.filter(r => r.amount > 0).map(r => ({ account: r.account ?? INCOME, amountMinor: -r.amount, taxCode: r.code, productionId: r.production_id, performanceId: r.performance_id }))
}
