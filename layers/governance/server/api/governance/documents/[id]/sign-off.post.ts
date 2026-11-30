// GV-09 (D3 to D6): approve the latest version or review the current one unchanged. Who may is the
// kind's sign-off ability on the attached record, so the service checks it.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requireDocument } from '../../../../register/documents'
import { signOff, signOffInput } from '../../../../register/versions'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  input: signOffInput,
}, async (event, { actor, input, unit }) => signOff(unit.view(), actor, await requireDocument(getRouterParam(event, 'id', { decode: true }) ?? ''), input))
