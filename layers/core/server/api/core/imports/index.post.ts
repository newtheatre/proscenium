// A new programme import from a spreadsheet (sent as base64) or a pretalx schedule address, read and
// previewed; nothing is made until it is applied (C-63, IM1 to IM5).
import { z } from 'zod'
import { defineRoute } from '#kit'
import { createImport } from '../../../programme/import/service'
import { importView } from '../../../programme/import/view'

const place = { seasonId: z.string().min(1), collectionId: z.string().min(1).nullable().default(null) }

export default defineRoute({
  ability: 'core.programme.import',
  rateLimit: 'write',
  input: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('spreadsheet'), file: z.string().min(1).max(2_800_000), ...place }), // not-policy: 2 MB as base64
    z.object({ kind: z.literal('pretalx'), url: z.string().trim().startsWith('https://').max(500), ...place }), // not-policy: the column's bound on an address
  ]),
}, async (_event, { input, unit, actor }) => {
  const id = await createImport(unit.view(), input, actor.accountId ?? null)
  await unit.commit()
  return importView(id)
})
