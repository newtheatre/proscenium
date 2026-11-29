// P5: every performance of a festival, so My plan can be drawn from the ids it holds, on the device or the account.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { allOf, festivalBySlug } from '../../../../timetable'

export default defineRoute({ public: true, rateLimit: 'default' }, async (event, { actor }) => allOf(await festivalBySlug(getRouterParam(event, 'slug', { decode: true }) ?? '', actor)))
