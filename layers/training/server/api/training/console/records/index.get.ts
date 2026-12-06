// K5 People: one row per person and course, the latest training record with its standing and dates.
import { getQuery } from 'nuxt/server'
import { defineRoute, readListQuery } from '#kit'
import { recordRows } from '../../../../console-people'
import { personSearch, typedOf } from '../../../../people-search'
import source from '../../../../lists/records'

export default defineRoute({ ability: 'training.record.view', rateLimit: 'default' }, async (event, { actor, unit }) => {
  const query = getQuery(event) as Record<string, string | string[] | undefined>
  const read = await readListQuery({ ...query, q: undefined }, source)
  const { found, ignoredWords, searchTooShort } = await personSearch(unit.view(), actor, typedOf(query))
  const competency = Array.isArray(query.competency) ? query.competency[0] : query.competency
  const { rows, total } = await recordRows(read, found, competency || undefined)
  return { rows, total, dropped: read.dropped, ignoredWords, searchTooShort }
})
