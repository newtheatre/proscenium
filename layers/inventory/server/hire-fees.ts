// Kit hire (CO-44): a fee on a production loan, set by the department, which Companies charges on the
// settlement of the production's engagement, in the theatre's currency. No other kind of loan has one.
import { z } from 'zod'
import { all, nowMs, refuse, wordsFrom, type UnitView } from '#kit'
import catalogue from '../i18n/en-GB.json'
import type { Loan } from './loans'

const say = wordsFrom(catalogue)

export const hireFeeInput = z.object({ hireFeeMinor: z.number().int().min(0).max(100_000_000) }).strict() // not-policy: a shape bound, a million pounds

export function setHireFee(unit: UnitView, loan: Loan, hireFeeMinor: number): void {
  if (loan.kind !== 'production') refuse('inventory.loan.production-only', 'Only a production\'s loan has a hire fee.', { status: 409 })
  unit.add({ sql: 'UPDATE inventory_loans SET hire_fee_minor = ?, updated_at = ? WHERE id = ? AND kind = \'production\' AND state NOT IN (\'declined\', \'cancelled\')', params: [hireFeeMinor, nowMs(), loan.id] })
    .expect(1, { code: 'inventory.loan.closed', reason: 'This loan was declined or cancelled, so it has no hire fee.', remedy: 'Reload the page.' })
  unit.audit({ action: 'update', record: ['inventory.loan', loan.id], detail: { hireFeeMinor } })
}

/** companies.settlement-charge: the production's loans with a fee, approved or later, one line each. */
export async function kitHireLines(engagement: { productionId: string | null }) {
  if (!engagement.productionId) return []
  const rows = await all<{ id: string, fee: number, department: string }>(`SELECT o.id, o.hire_fee_minor AS fee, d.name AS department FROM inventory_loans o
    JOIN inventory_departments d ON d.id = o.department_id WHERE o.production_id = ? AND o.hire_fee_minor > 0 AND o.state IN ('approved', 'out', 'returned') ORDER BY o.starts_at, o.id`, engagement.productionId)
  return rows.map(r => ({ sourceRef: `inventory:${r.id}`, label: say('inventory.kit-hire.label', { department: r.department }), amountMinor: r.fee }))
}
