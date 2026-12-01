// A declaration step's own questions, asked on M12 beside the statement (E5).
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { declarationFormFor } from '../../../../../../evidence'

export default defineRoute({
  ability: 'training.course.view',
  record: event => ['training.course', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, (event, { record }) => declarationFormFor(record!.id, getRouterParam(event, 'step')!))
