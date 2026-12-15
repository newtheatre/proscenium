// The words as typed, drawn as they would be sent, with sample values. Writes nothing (C-31).
import { getRequestURL, getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { previewTemplate } from '../../../../notifications/preview'
import { wordsInput } from '../../../../notifications/templates'

export default defineRoute({ ability: 'core.template.edit', rateLimit: 'default', input: wordsInput }, async (event, { input }) =>
  previewTemplate(getRouterParam(event, 'type') ?? '', input, getRequestURL(event).origin))
