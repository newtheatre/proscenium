// EL-19: the requirements who may vote can be made of, with the default from the settings.
import { getQuery } from 'nuxt/server'
import { defineRoute } from '#kit'
import { electorateOptions } from '../../electorate'
import { requireElection } from '../../elections'

export default defineRoute({
  ability: 'elections.election.manage',
  rateLimit: 'default',
}, async (event) => {
  const id = getQuery(event).id
  const stored = typeof id === 'string' && id ? (await requireElection(id)).electorateRefs : []
  return electorateOptions(stored)
})
