// P12: a venue's events in the current festival, by day.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { venueEvents } from '../../../../../site'

export default defineRoute({ public: true, rateLimit: 'default' }, async event => venueEvents(getRouterParam(event, 'id', { decode: true }) ?? ''))
