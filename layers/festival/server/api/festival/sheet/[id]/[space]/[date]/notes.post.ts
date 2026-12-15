// VD-5: a hand-over note added to a venue-day sheet.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { festivalById } from '../../../../../../festivals'
import { noteInput } from '../../../../../../inputs'
import { addNote } from '../../../../../../sheets'

export default defineRoute({ ability: 'festival.sheet.note', rateLimit: 'write', input: noteInput }, async (event, { actor, unit, input }) => {
  const row = await festivalById(getRouterParam(event, 'id'))
  return addNote(unit, actor, { festival: row, spaceId: getRouterParam(event, 'space') ?? '', day: getRouterParam(event, 'date') ?? '' }, input.body)
})
