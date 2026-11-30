// Anyone who sees an agreed loan asks the department for a later date (INV-26, L10).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { dueBackInput } from '../../../../../shared/loans'
import { requireView } from '../../../../loan-access'
import { loanOf } from '../../../../lending'
import { askMoreTime } from '../../../../redating'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', idempotent: true, input: dueBackInput }, async (event, { input, unit, actor }) => {
  const loan = await loanOf(getRouterParam(event, 'id', { decode: true })!)
  await requireView(actor, loan)
  await askMoreTime(unit.view(), loan, input.dueBackOn)
  unit.audit({ action: 'update', record: ['inventory.loan', loan.id], detail: { moreTimeOn: input.dueBackOn } })
  return { loanId: loan.id }
})
