// K7 Matrix: people down, competencies across, a word in every cell; a page of people at a time.
import { defineRoute, useSetting } from '#kit'
import { matrix } from '../../../../console-people'
import { matrixQuery } from '../../../../inputs'
import { personSearch } from '../../../../people-search'

export default defineRoute({ ability: 'training.record.view', rateLimit: 'default', input: matrixQuery }, async (_event, { input, actor, unit }) => {
  const size = Number(await useSetting('core.lists.page-size' as never))
  const { found, ignoredWords, searchTooShort } = await personSearch(unit.view(), actor, (input.q ?? '').trim())
  const page = await matrix({ found, competencyId: input.competency, withinDays: input.within ? Number(input.within) : undefined, limit: size, offset: (input.page - 1) * size })
  return { ...page, page: input.page, size, ignoredWords, searchTooShort }
})
