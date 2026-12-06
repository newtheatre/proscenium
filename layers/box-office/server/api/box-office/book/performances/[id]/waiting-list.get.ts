// Whether a performance's waiting list takes places now, for the join page.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { waitingListOpen } from '../../../../../waiting-list'

export default defineRoute({ public: true, rateLimit: 'default' }, async event => ({ open: await waitingListOpen(getRouterParam(event, 'id', { decode: true })!) }))
