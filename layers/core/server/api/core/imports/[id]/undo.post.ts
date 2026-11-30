// Undoes an import: refused while anything it made has left draft, naming them (C-63).
import { z } from 'zod'
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { undoImport } from '../../../../programme/import/apply'
import { importView } from '../../../../programme/import/view'

export default defineRoute({
  ability: 'core.programme.import',
  rateLimit: 'write',
  input: z.object({}),
}, async (event, { unit }) => {
  const id = getRouterParam(event, 'id', { decode: true }) ?? ''
  await undoImport(unit.view(), id)
  await unit.commit()
  return importView(id)
})
