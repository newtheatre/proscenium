// GV-07.2: change a document's title, summary, owner, review period or visibility (short of public).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { changeDocument, documentPatch, requireDocument } from '../../../register/documents'

export default defineRoute({
  ability: 'governance.document.manage',
  record: event => ['governance.document', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: documentPatch,
}, async (_event, { input, record, unit }) => {
  await changeDocument(unit.view(), await requireDocument(record!.id), input)
  return { ok: true }
})
