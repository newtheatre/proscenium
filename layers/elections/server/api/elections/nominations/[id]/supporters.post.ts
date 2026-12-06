// EL-13 (N4): the nominee asks someone, by their address, to propose or second their nomination.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { supportInput } from '../../../../input'
import { requireOwnNomination } from '../../../../nominations'
import { askSupport } from '../../../../supporters'

export default defineRoute({
  ability: 'signed-in',
  record: event => ['elections.nomination', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: supportInput,
}, async (_event, { actor, record, input, unit }) => {
  return askSupport(unit.view(), await requireOwnNomination(actor, record!.id), input)
})
