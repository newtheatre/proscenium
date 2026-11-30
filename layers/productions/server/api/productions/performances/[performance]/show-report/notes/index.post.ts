// PD-28: a note by department before submit; an addendum after it (PD-31).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { requirePerformance } from '../../../../../../show-reports'
import { addNote, noteInput } from '../../../../../../show-report-writes'

export default defineRoute({
  ability: 'productions.report.write',
  record: event => ['core.performance', getRouterParam(event, 'performance', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: noteInput,
}, async (_event, { actor, input, record, unit }) => addNote(unit.view(), actor, await requirePerformance(record!.id), input))
