// EL-02: the console's elections list, newest voting first.
import { defineRoute } from '#kit'
import { listElections } from '../../elections'

export default defineRoute({
  ability: 'elections.election.view',
  rateLimit: 'default',
}, async () => ({ elections: await listElections() }))
