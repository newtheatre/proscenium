// R3: an action in a sent report ticked done, by its department or a stage manager (checked inside).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { doneNote } from '../../../../reports'

export default defineRoute({ ability: 'signed-in', input: z.object({}), rateLimit: 'write', idempotent: true }, async (event, { unit, actor }) => doneNote(unit.view(), actor, getRouterParam(event, 'id', { decode: true })!))
