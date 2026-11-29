// Part 3: apply, grant, refuse, withdraw, or record that no licence is needed.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { moveInput, moveLicence, requireLicence } from '../../../../../licences'

export default defineRoute({
  ability: 'productions.licence.manage',
  record: event => ['core.production', getRouterParam(event, 'id')],
  rateLimit: 'write',
  idempotent: true,
  input: moveInput,
}, async (event, { input, record, unit }) => ({ state: await moveLicence(unit.view(), await requireLicence(getRouterParam(event, 'licence') ?? '', record!.id), input) }))
