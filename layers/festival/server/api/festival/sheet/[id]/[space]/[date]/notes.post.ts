// VD-5: a hand-over note added to a venue-day sheet.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { festivalById } from '../../../../../../festivals'
import { noteInput } from '../../../../../../inputs'
import { addNote } from '../../../../../../sheets'

export default defineRoute({ ability: 'festival.sheet.note', rateLimit: 'write', input: noteInput }, async (event, { actor, unit, input }) => {
  const row = await festivalById(getRouterParam(event, 'id', { decode: true }))
  return addNote(unit, actor, { festival: row, spaceId: getRouterParam(event, 'space', { decode: true }) ?? '', day: getRouterParam(event, 'date', { decode: true }) ?? '' }, input.body)
})
