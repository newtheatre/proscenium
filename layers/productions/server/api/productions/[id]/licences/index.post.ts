// PD-21: a licence the production needs, or a record that none is needed.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { addLicence, licenceInput } from '../../../../licences'

export default defineRoute({
  ability: 'productions.licence.manage',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: licenceInput,
}, async (_event, { actor, input, record, unit }) => ({ id: await addLicence(unit.view(), actor, record!.id, input) }))
