// GV-08: a document's page: its details and state, its versions and their sign-offs, and what the
// person may do.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { documentPermissions, documentVersions, ownerLabel } from '../../../register/detail'
import { requireDocument } from '../../../register/documents'
import { documentKinds } from '../../../register/kinds'

export default defineRoute({
  ability: 'governance.document.view',
  record: event => ['governance.document', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { actor, record }) => {
  const document = await requireDocument(record!.id)
  const [versions, permissions, kinds, owner] = await Promise.all([documentVersions(document.id), documentPermissions(actor, document), documentKinds(), ownerLabel(document)])
  // A kind whose module is off has no label to give; the page names it as switched off.
  return { document, kindLabel: kinds.find(k => k.id === document.kind)?.label ?? 'governance.kinds.switched-off', owner, versions, ...permissions }
})
