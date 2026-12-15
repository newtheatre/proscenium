// GV-08.1 (D2): file an uploaded file as the document's next version.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { requireDocument } from '../../../../register/documents'
import { uploadVersion, versionInput } from '../../../../register/versions'

export default defineRoute({
  ability: 'governance.document.upload',
  record: event => ['governance.document', getRouterParam(event, 'id')],
  rateLimit: 'write',
  input: versionInput,
}, async (_event, { actor, input, record, unit }) => uploadVersion(unit.view(), actor, await requireDocument(record!.id), input))
