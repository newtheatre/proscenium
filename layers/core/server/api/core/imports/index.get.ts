// The programme imports, newest first, with each one's state and counts (C-63).
import { z } from 'zod'
import { defineRoute } from '#kit'
import { listImports } from '../../../programme/import/view'

export default defineRoute({
  ability: 'core.programme.import',
  rateLimit: 'default',
  input: z.object({}),
}, async () => ({ imports: await listImports() }))
