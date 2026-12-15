// A register document's files: every version to a document viewer, the version in force to whoever
// the document's visibility admits.
import type { FileAccess } from '#modules/core'
import { mayReadDocumentFile } from '../../register/read'

export default {
  canRead: (actor, record, file) => mayReadDocumentFile(actor, record.id, file.id),
} satisfies FileAccess
