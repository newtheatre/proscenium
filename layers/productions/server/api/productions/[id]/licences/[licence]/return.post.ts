// PD-26: mark the return sent. The snapshot is fixed and the royalty line made final.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { markReturnSent, sentInput } from '../../../../../licence-return'
import { requireLicence } from '../../../../../licences'

export default defineRoute({
  ability: 'productions.licence.manage',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: sentInput,
}, async (event, { input, record, unit }) => ({ totalMinor: await markReturnSent(unit.view(), await requireLicence(getRouterParam(event, 'licence', { decode: true }) ?? '', record!.id), input) }))
