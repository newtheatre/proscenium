// GV-07: the register, every document the person may view, most urgent first, with its derived state and
// what the person may do to it (the row menu); or those of one record, for the record's documents tab.
import { z } from 'zod'
import { can, defineRoute } from '#kit'
import { documentPermissions } from '../../../register/detail'
import { listDocuments } from '../../../register/documents'
import { documentKinds } from '../../../register/kinds'
import { mayViewAll } from '../../../register/read'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'default',
  input: z.object({ recordType: z.string().min(1).optional(), recordId: z.string().min(1).optional() }),
}, async (_event, { actor, input }) => {
  const rows = input.recordType && input.recordId
    ? await listDocuments('d.record_type = ? AND d.record_id = ?', input.recordType, input.recordId)
    : await listDocuments()
  const seen = await Promise.all(rows.map(r => mayViewAll(actor, r.id)))
  const kinds = await documentKinds()
  return {
    documents: await Promise.all(rows.filter((_, i) => seen[i]).map(async r => ({ ...r, ...await documentPermissions(actor, r) }))),
    kinds: kinds.map(k => ({ id: k.id, label: k.label, attachesTo: k.attachesTo ?? null, mayBePublic: k.mayBePublic })),
    mayCreate: (await can(actor, 'governance.document.manage')).allowed,
  }
})
