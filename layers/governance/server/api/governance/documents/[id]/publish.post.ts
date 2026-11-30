// GV-07.4 (D9): make a document public, for kinds that allow it. Privileged, so it asks for a strong
// and fresh sign-in.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { requireDocument } from '../../../../register/documents'
import { publishDocument } from '../../../../register/versions'

export default defineRoute({
  ability: 'governance.document.publish',
  record: event => ['governance.document', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({}),
}, async (_event, { record, unit }) => {
  await publishDocument(unit.view(), await requireDocument(record!.id))
  return { ok: true }
})
