// One of my loans (S14, INV-27), read-only; a request may still be cancelled, and more time asked for once agreed (L10).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { loanDetail } from '../../../../loan-reading'
import { loanOf } from '../../../../lending'

export default defineRoute({
  ability: 'inventory.loan.view',
  record: event => ['inventory.loan', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (event, { actor }) => {
  const loan = await loanOf(getRouterParam(event, 'id', { decode: true })!)
  const mine = loan.responsibleAccountId === actor.accountId
  const can = { approve: false, edit: false, submit: false, extend: false, cancel: mine && loan.state === 'requested', askMoreTime: ['approved', 'out'].includes(loan.state), issue: false }
  return { loan: await loanDetail(loan.id, can) }
})
