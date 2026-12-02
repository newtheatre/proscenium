// Budgets' answer to invoicing.cost-coding (IE-24): spending lines of approved budgets for a bill line,
// what charging one would leave, and an approved spending request fulfilled when the bill is approved.
import { all, first, nowMs, type UnitView } from '#kit'
import { budgetLines, leftAfterPending, requireBudget, requireLine } from '../../budgets'
import { offeredLines } from '../../requests'

const OFFERED = "FROM budgets_lines l JOIN budgets_budgets b ON b.id = l.budget_id WHERE b.state = 'approved' AND l.kind = 'expense' AND l.archived_at IS NULL"

async function openOn(lineId: string, requestId: string): Promise<number | null> {
  const row = await first<{ remainingMinor: number }>(
    "SELECT amount_minor - fulfilled_minor AS remainingMinor FROM budgets_spending_requests WHERE id = ? AND line_id = ? AND state = 'approved'", requestId, lineId)
  return row ? row.remainingMinor : null
}

export default {
  async lines() {
    const requests = await all<{ id: string, lineId: string, description: string, remainingMinor: number }>(
      `SELECT r.id, r.line_id AS lineId, r.description, r.amount_minor - r.fulfilled_minor AS remainingMinor
        FROM budgets_spending_requests r WHERE r.state = 'approved' AND r.line_id IN (SELECT l.id ${OFFERED}) ORDER BY r.created_at`)
    const offered = await offeredLines()
    const left = new Map<string, number>()
    for (const budgetId of new Set(offered.map(l => l.budgetId))) {
      for (const l of (await budgetLines(await requireBudget(budgetId))).lines) left.set(l.id, leftAfterPending(l.figures))
    }
    return offered.map(l => ({
      id: l.id, name: l.name, budgetName: l.budgetName, remainingMinor: left.get(l.id) ?? 0,
      requests: requests.filter(r => r.lineId === l.id).map(r => ({ id: r.id, description: r.description, remainingMinor: r.remainingMinor })),
    }))
  },

  /** How far over the line this spend takes it, less what a request it fulfils already holds. */
  async check(lineId: string, spend: { amountMinor: number, requestId?: string | null }) {
    if (!await first(`SELECT 1 ${OFFERED} AND l.id = ?`, lineId)) return { offered: false as const }
    const { budget, line } = await requireLine(lineId)
    const figures = (await budgetLines(budget)).lines.find(l => l.id === lineId)?.figures
    const held = spend.requestId ? await openOn(lineId, spend.requestId) : null
    const adds = spend.amountMinor - Math.min(spend.amountMinor, held ?? 0)
    return {
      offered: true as const, requestOpen: held !== null, lineName: line.name, budgetName: budget.name,
      remainingMinor: figures ? leftAfterPending(figures) : 0, overByMinor: Math.max(0, adds - (figures ? leftAfterPending(figures) : 0)),
    }
  },

  /** BC-27 for bills: fulfils the request up to its amount; a request since closed is left alone. */
  async fulfil(unit: UnitView, requestId: string, by: { module: string, type: string, id: string, amountMinor: number }) {
    unit.add({
      sql: `UPDATE budgets_spending_requests SET fulfilled_minor = min(amount_minor, fulfilled_minor + ?1),
              state = CASE WHEN fulfilled_minor + ?1 >= amount_minor THEN 'fulfilled' ELSE state END, updated_at = ?2
            WHERE id = ?3 AND state = 'approved'`, // not-policy: numbered parameters
      params: [by.amountMinor, nowMs(), requestId],
    })
    unit.audit({ action: 'state', record: ['budgets.request', requestId], detail: { fulfilledBy: by.type, recordId: by.id, amountMinor: by.amountMinor } })
  },
}
