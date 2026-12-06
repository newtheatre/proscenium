// The person reaches a section; the last one signs the lesson off and may award (O1, O2, TR-40).
import { getRouterParam } from 'nuxt/server'
import { z } from 'zod'
import { defineRoute } from '#kit'
import { reachSection } from '../../../../../../../../lessons'

export default defineRoute({
  ability: 'training.course.view',
  record: event => ['training.course', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'write',
  input: z.object({}).strict(),
}, (event, { record, actor, unit }) => reachSection(unit.view(), actor, { courseId: record!.id, stepId: getRouterParam(event, 'step', { decode: true })!, sectionId: getRouterParam(event, 'section', { decode: true })! }))
