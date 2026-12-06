// PD-20: edit, archive or restore a rights holder. Licences keep pointing at an archived one.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { changeHolder, holderPatch, requireHolder } from '../../../rights-holders'

export default defineRoute({ ability: 'productions.licence.manage', rateLimit: 'write', input: holderPatch }, async (event, { input, unit }) => {
  changeHolder(unit.view(), await requireHolder(getRouterParam(event, 'id', { decode: true }) ?? ''), input)
  return { ok: true }
})
