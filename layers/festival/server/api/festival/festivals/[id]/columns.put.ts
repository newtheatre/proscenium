// C2's Timetable columns section (FE-12): the columns in order, left to right.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { festivalFor } from '../../../../festivals'
import { columnsInput } from '../../../../inputs'
import { saveColumns } from '../../../../layout'

export default defineRoute({ ability: 'signed-in', rateLimit: 'write', input: columnsInput }, async (event, { input, actor, unit }) => {
  await saveColumns(unit, await festivalFor(actor, getRouterParam(event, 'id'), 'festival.festival.manage'), input.columns)
  return { saved: true }
})
