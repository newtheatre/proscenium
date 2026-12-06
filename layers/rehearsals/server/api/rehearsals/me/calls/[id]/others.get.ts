// V2, M2: who else is called to one of the person's calls, shown only while the team sees the whole schedule.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { othersCalled } from '../../../../../mine'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' },
  async (event, { actor }) => ({ others: await othersCalled(actor.accountId!, getRouterParam(event, 'id', { decode: true })!) }))
