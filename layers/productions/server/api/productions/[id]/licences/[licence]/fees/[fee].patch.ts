// PD-24: change a fee's amount or date, record it settled, or withdraw it; Budgets hears each change.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { changeFee, feePatch, requireFee } from '../../../../../../licence-fees'
import { requireLicence } from '../../../../../../licences'

export default defineRoute({
  ability: 'productions.licence.manage',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: feePatch,
}, async (event, { input, record, unit }) => {
  const licence = await requireLicence(getRouterParam(event, 'licence', { decode: true }) ?? '', record!.id)
  await changeFee(unit.view(), licence, await requireFee(getRouterParam(event, 'fee', { decode: true }) ?? '', licence.id), input)
  return { ok: true }
})
