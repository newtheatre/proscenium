// PD-20: edit, archive or restore a rights holder. Licences keep pointing at an archived one.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { changeHolder, holderPatch, requireHolder } from '../../../rights-holders'

export default defineRoute({ ability: 'productions.licence.manage', rateLimit: 'write', input: holderPatch }, async (event, { input, unit }) => {
  changeHolder(unit.view(), await requireHolder(getRouterParam(event, 'id') ?? ''), input)
  return { ok: true }
})
