// EL-27: one person's standing at the desk, checked live: may vote, voted (and how), or not and why.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireElection } from '../../../../elections'
import { personAtDesk } from '../../../../meeting'

export default defineRoute({
  ability: 'elections.register.check-in',
  record: event => ['elections.election', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (event, { record, unit }) => {
  const accountId = getRouterParam(event, 'account', { decode: true })!
  unit.audit({ action: 'read', record: ['elections.election', record!.id], detail: { standing: true } })
  return personAtDesk(await requireElection(record!.id), accountId)
})
