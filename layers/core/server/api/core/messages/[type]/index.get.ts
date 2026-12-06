// One message's shipped words, its draft and its published versions (C-31).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { templateFor } from '../../../../notifications/templates'

export default defineRoute({ ability: 'core.template.edit', rateLimit: 'default' }, async event => templateFor(getRouterParam(event, 'type', { decode: true }) ?? ''))
