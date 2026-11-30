// The department sets a new due date, checked against every promised and out line (INV-26, L10).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { dueBackInput } from '../../../../../shared/loans'
import { loanOf } from '../../../../lending'
import { extendLoan } from '../../../../redating'

export default defineRoute({
  ability: 'inventory.loan.approve',
  record: event => ['inventory.loan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: dueBackInput,
}, async (event, { input, unit }) => {
  const loan = await loanOf(getRouterParam(event, 'id', { decode: true })!)
  await extendLoan(unit.view(), loan, input.dueBackOn)
  unit.audit({ action: 'update', record: ['inventory.loan', loan.id], detail: { dueBackOn: input.dueBackOn } })
  return { loanId: loan.id, dueBackOn: input.dueBackOn }
})
