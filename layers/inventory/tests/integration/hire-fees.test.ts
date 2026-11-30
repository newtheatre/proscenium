// CO-44: a hire fee on a loan the theatre charges a company for. A member's loan has none, and a loan
// declined or cancelled takes none; Companies' settlement test covers the charge itself.
import { beforeAll, describe, expect, it } from 'vitest'
import { newId } from '#kit'
import { inContext, rows } from '../../../../tests/integration/helpers'
import { setHireFee } from '../../server/hire-fees'
import { getLoan } from '../../server/loans'
import { DAY, NOV_24, attempt, ready, request, shelf } from './stage'

beforeAll(ready)

describe('hire fees (CO-44)', () => {
  it('sets a fee on an outside loan, never on a member\'s loan or a cancelled one', async () => {
    const s = await shelf()
    const mine = await request(s, 1, 2, [])
    expect(await attempt(unit => setHireFee(unit, mine, 500))).toBe('inventory.loan.member-no-fee')

    const outside = newId('kln')
    await rows(`INSERT INTO inventory_loans (id, department_id, kind, state, borrower_name, borrower_email, starts_at, due_back_on, due_back_at, created_at, updated_at)
      VALUES (?, ?, 'outside', 'approved', 'Another society', 'kit@example.org', ?, '2026-11-30', ?, 0, 0)`, outside, s.departmentId, NOV_24, NOV_24 + 5 * DAY)
    const loan = (await inContext(() => getLoan(outside)))!
    expect(await attempt(unit => setHireFee(unit, loan, 4000))).toBe('ok')
    expect(await rows('SELECT hire_fee_minor FROM inventory_loans WHERE id = ?', outside)).toEqual([{ hire_fee_minor: 4000 }])

    await rows('UPDATE inventory_loans SET state = \'cancelled\', cancel_reason = \'Not needed\' WHERE id = ?', outside)
    expect(await attempt(unit => setHireFee(unit, loan, 100))).toBe('inventory.loan.closed')
  })
})
