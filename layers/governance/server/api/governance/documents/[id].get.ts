// GV-08: a document's page: its details and state, its versions and their sign-offs, and what the
// person may do.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { documentPermissions, documentVersions } from '../../../register/detail'
import { requireDocument } from '../../../register/documents'

export default defineRoute({
  ability: 'governance.document.view',
  record: event => ['governance.document', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (_event, { actor, record }) => {
  const document = await requireDocument(record!.id)
  const [versions, permissions] = await Promise.all([documentVersions(document.id), documentPermissions(actor, document)])
  return { document, versions, ...permissions }
})
