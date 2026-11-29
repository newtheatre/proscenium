// The department says no to more time; the loan keeps its date (INV-26, L10).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { z } from 'zod'
import { loanOf } from '../../../../lending'
import { refuseMoreTime } from '../../../../redating'

export default defineRoute({
  ability: 'inventory.loan.approve',
  record: event => ['inventory.loan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: z.object({}).strict(),
}, async (event, { unit }) => {
  const loan = await loanOf(getRouterParam(event, 'id', { decode: true })!)
  await refuseMoreTime(unit.view(), loan)
  unit.audit({ action: 'update', record: ['inventory.loan', loan.id], detail: { moreTime: 'refused' } })
  return { loanId: loan.id }
})
