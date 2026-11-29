// P5: the performances in my plan for one festival.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { festivalParam } from '../../../inputs'
import { planOf } from '../../../plan'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (event, { actor }) => ({ performanceIds: await planOf(actor, festivalParam(getRouterParam(event, 'id', { decode: true }))) }))
