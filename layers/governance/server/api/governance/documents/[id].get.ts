// GV-08: a document's page: its details and state, its versions and their sign-offs, and what the
// person may do.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { documentPermissions, documentVersions, ownerLabel } from '../../../register/detail'
import { requireDocument } from '../../../register/documents'
import { requireKind } from '../../../register/kinds'

export default defineRoute({
  ability: 'governance.document.view',
  record: event => ['governance.document', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (_event, { actor, record }) => {
  const document = await requireDocument(record!.id)
  const [versions, permissions, kind, owner] = await Promise.all([documentVersions(document.id), documentPermissions(actor, document), requireKind(document.kind), ownerLabel(document)])
  return { document, kindLabel: kind.label, owner, versions, ...permissions }
})
