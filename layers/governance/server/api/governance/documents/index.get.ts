// GV-07: the register, every document the person may view, most urgent first, with its derived state and
// what the person may do to it (the row menu); or those of one record, for the record's documents tab.
import { z } from 'zod'
import { can, defineRoute } from '#kit'
import { documentPermissions } from '../../../register/detail'
import { listDocuments } from '../../../register/documents'
import { recordKinds } from '../../../register/attached'
import { documentKinds } from '../../../register/kinds'
import { mayViewAll } from '../../../register/read'

export default defineRoute({
  ability: 'signed-in',
  rateLimit: 'default',
  input: z.object({ recordType: z.string().min(1).optional(), recordId: z.string().min(1).optional() }),
}, async (_event, { actor, input }) => {
  const kinds = await documentKinds()
  const declared = new Set(kinds.map(k => k.id))
  // GV-15: on a record, a kind whose module is off is hidden; managers still find it in the register.
  const rows = input.recordType && input.recordId
    ? (await listDocuments('d.record_type = ? AND d.record_id = ?', input.recordType, input.recordId)).filter(r => declared.has(r.kind))
    : await listDocuments()
  const seen = await Promise.all(rows.map(r => mayViewAll(actor, r.id)))
  return {
    ...(input.recordType && input.recordId ? { recordKinds: await recordKinds(actor, input.recordType, input.recordId) } : {}),
    documents: await Promise.all(rows.filter((_, i) => seen[i]).map(async r => ({ ...r, ...await documentPermissions(actor, r) }))),
    kinds: kinds.map(k => ({ id: k.id, label: k.label, attachesTo: k.attachesTo ?? null, mayBePublic: k.mayBePublic })),
    mayCreate: (await can(actor, 'governance.document.manage')).allowed,
  }
})
