// One programme import: its preview, mapping and the choices for mapping, and what undo is refused for (C-63).
import { z } from 'zod'
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { importView } from '../../../programme/import/view'

export default defineRoute({
  ability: 'core.programme.import',
  rateLimit: 'default',
  input: z.object({}),
}, async event => importView(getRouterParam(event, 'id', { decode: true }) ?? ''))
