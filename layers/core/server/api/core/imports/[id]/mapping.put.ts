// The import's rooms, categories and tracks mapped again, and the preview with them (C-63).
import { z } from 'zod'
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { setMapping } from '../../../../programme/import/service'
import { importView } from '../../../../programme/import/view'

const names = z.record(z.string().max(200), z.string().min(1).max(40)) // not-policy: a source's name and an id's bounds

export default defineRoute({
  ability: 'core.programme.import',
  rateLimit: 'write',
  input: z.object({ rooms: names, categories: names, tracks: names }),
}, async (event, { input, unit }) => {
  const id = getRouterParam(event, 'id', { decode: true }) ?? ''
  await setMapping(unit.view(), id, input)
  await unit.commit()
  return importView(id)
})
