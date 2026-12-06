// P5: what issuing a call sheet for a window would publish and send, and one person's message; nothing changes.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { sheetPreviewInput } from '../../../../../../shared/calls'
import { previewSheet } from '../../../../../sheets'

export default defineRoute({
  ability: 'rehearsals.schedule.manage',
  record: event => ['core.production', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
  input: sheetPreviewInput,
}, async (event, { input }) => previewSheet(getRouterParam(event, 'id', { decode: true })!, input))
