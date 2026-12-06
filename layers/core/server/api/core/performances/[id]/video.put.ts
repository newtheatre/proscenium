// Sets or clears a performance's livestream or recording (C-64, VL1).
import { z } from 'zod'
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { setPerformanceVideo } from '../../../../programme/performance-video'
import { VIDEO_KINDS } from '../../../../../shared/video'

export default defineRoute({
  ability: 'core.performance.schedule',
  record: event => ['core.performance', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({
    videoUrl: z.string().trim().url().startsWith('https://').max(500).nullable(), // not-policy: the column's bound (VL1)
    videoKind: z.enum(VIDEO_KINDS).nullable(),
  }).strict(),
}, async (_event, { unit, record, input }) => {
  await setPerformanceVideo(unit, record!.id, input)
  return { id: record!.id }
})
