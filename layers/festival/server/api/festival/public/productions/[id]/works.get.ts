// P6 and P7: an exhibition's works as everyone sees them (WK-6, WK-7).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { publicWorks } from '../../../../../works'

export default defineRoute({ public: true, rateLimit: 'default' }, async event => publicWorks(getRouterParam(event, 'id', { decode: true }) ?? ''))
