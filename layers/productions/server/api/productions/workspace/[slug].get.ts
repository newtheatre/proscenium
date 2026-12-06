// S14: one production's workspace, by its slug, for whoever may see its team.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { workspaceOf } from '../../../workspace'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (event, { actor }) => workspaceOf(actor, getRouterParam(event, 'slug', { decode: true }) ?? ''))
