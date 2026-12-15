// governance.record-viewer (GV-16): whoever may view the record a document is attached to, such as a
// production. By default it lets them read the document, as the record's Documents tab promises.
import { can, defineFact } from '#kit'
import { holdersOf } from '#modules/core'
import { attachedRecord } from '../register/attached'

export default defineFact(async (actor, record) => {
  const attached = record?.type === 'governance.document' ? await attachedRecord(record.id) : null
  return !!attached && (await can(actor, attached.view as never, [attached.type, attached.id])).allowed
}, {
  holders: async (record) => {
    const attached = record?.type === 'governance.document' ? await attachedRecord(record.id) : null
    return attached ? holdersOf(attached.view, [attached.type, attached.id]) : []
  },
})
