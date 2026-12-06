// GV-07.3 (D8): retire a document; document managers and its owner may.
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { can, defineRoute, fact, refuse } from '#kit'
import { requireDocument, retireDocument } from '../../../../register/documents'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'write',
  input: z.object({}),
}, async (event, { actor, unit }) => {
  const doc = await requireDocument(getRouterParam(event, 'id', { decode: true }) ?? '')
  const ref = ['governance.document', doc.id] as const
  if (!(await can(actor, 'governance.document.manage')).allowed && !await fact('governance.owns-document', actor, ref))
    refuse('core.access.denied', 'Only the document\'s owner or a document manager can retire it.', { status: 403 })
  retireDocument(unit.view(), actor, doc)
  return { ok: true }
})
