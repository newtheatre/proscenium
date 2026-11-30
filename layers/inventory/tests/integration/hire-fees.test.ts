// CO-44: a hire fee on a production's loan, which Companies charges on the production's settlement. No
// other kind of loan has one; a loan declined or cancelled takes none; only lent or lending loans charge.
import { beforeAll, describe, expect, it } from 'vitest'
import { newId } from '#kit'
import { inContext, rows } from '../../../../tests/integration/helpers'
import { kitHireLines, setHireFee } from '../../server/hire-fees'
import { getLoan } from '../../server/loans'
import { DAY, NOV_24, attempt, ready, request, shelf } from './stage'

let productionId = ''
beforeAll(async () => {
  await ready()
  productionId = newId('prd')
  await rows('INSERT INTO core_productions (id, slug, title, kind, state, listed, credits_public, interval_count, advisories_confirmed_none, created_at) VALUES (?, ?, \'Kit show\', \'own\', \'draft\', 1, 1, 0, 0, 0)', productionId, `kit-show-${productionId.slice(-8)}`)
})

let made = 0
// Each loan starts a minute after the last, so kitHireLines' order (start, then id) is the order made.
async function loan(departmentId: string, kind: string, state: string, fee = 0): Promise<string> {
  const id = newId('kln')
  made += 1
  await rows(`INSERT INTO inventory_loans (id, department_id, kind, state, production_id, responsible_account_id, borrower_email, starts_at, due_back_on, due_back_at, hire_fee_minor, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, 'kit@example.org', ?, '2026-11-30', ?, ?, 0, 0)`, id, departmentId, kind, state, kind === 'production' ? productionId : null, kind === 'outside' ? null : 'acc_kit', NOV_24 + made * 60_000, NOV_24 + 5 * DAY, fee)
  return id
}
const fee = (id: string) => attempt(async unit => setHireFee(unit, (await inContext(() => getLoan(id)))!, 4000))

describe('hire fees (CO-44)', () => {
  it('sets a fee on a production\'s loan only, and never on one declined or cancelled', async () => {
    const s = await shelf()
    expect(await attempt(async unit => setHireFee(unit, await request(s, 1, 2, []), 500))).toBe('inventory.loan.production-only')
    expect(await fee(await loan(s.departmentId, 'outside', 'approved'))).toBe('inventory.loan.production-only')
    const lent = await loan(s.departmentId, 'production', 'approved')
    expect(await fee(lent)).toBe('ok')
    expect(await rows('SELECT hire_fee_minor FROM inventory_loans WHERE id = ?', lent)).toEqual([{ hire_fee_minor: 4000 }])
    await rows('UPDATE inventory_loans SET state = \'declined\' WHERE id = ?', lent)
    expect(await fee(lent)).toBe('inventory.loan.closed')
  })

  it('offers a line for each production loan approved, out or returned with a fee, and none for one asked for or free', async () => {
    const s = await shelf()
    const [approved, out] = [await loan(s.departmentId, 'production', 'approved', 1500), await loan(s.departmentId, 'production', 'out', 2500)]
    await loan(s.departmentId, 'production', 'requested', 900)
    await loan(s.departmentId, 'production', 'returned', 0)
    const lines = await inContext(() => kitHireLines({ productionId }))
    const department = (await rows<{ name: string }>('SELECT name FROM inventory_departments WHERE id = ?', s.departmentId))[0]!.name
    // Both loans start together, so their order is their random ids': compare in fee order instead.
    expect(lines.filter(l => [approved, out].map(id => `inventory:${id}`).includes(l.sourceRef)).sort((a, b) => a.amountMinor - b.amountMinor)).toEqual([
      { sourceRef: `inventory:${approved}`, label: `Kit hire from ${department}`, amountMinor: 1500 },
      { sourceRef: `inventory:${out}`, label: `Kit hire from ${department}`, amountMinor: 2500 },
    ])
    expect(lines).toHaveLength(2)
    expect(await inContext(() => kitHireLines({ productionId: null }))).toEqual([])
  })
})
