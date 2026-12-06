// PD-24: a fee line typed by hand (a deposit, an advance, a materials hire); announced for Budgets.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { addFee, feeInput } from '../../../../../../licence-fees'
import { requireLicence } from '../../../../../../licences'

export default defineRoute({
  ability: 'productions.licence.manage',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: feeInput,
}, async (event, { input, record, unit }) => ({ id: addFee(unit.view(), await requireLicence(getRouterParam(event, 'licence', { decode: true }) ?? '', record!.id), input) }))
