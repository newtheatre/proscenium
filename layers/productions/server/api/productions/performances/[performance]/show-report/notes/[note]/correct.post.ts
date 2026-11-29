// Part 3 "Correct a note": its author, before submit; the note itself is never changed.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { correctNote, noteInput } from '../../../../../../../show-report-writes'

export default defineRoute({
  ability: 'productions.report.write',
  record: event => ['core.performance', getRouterParam(event, 'performance', { decode: true })],
  rateLimit: 'write',
  idempotent: true,
  input: noteInput,
}, async (event, { actor, input, record, unit }) => ({ id: await correctNote(unit.view(), actor, { performanceId: record!.id, noteId: getRouterParam(event, 'note', { decode: true }) ?? '' }, input) }))
