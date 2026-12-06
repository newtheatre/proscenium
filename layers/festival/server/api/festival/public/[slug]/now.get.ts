// P3: what is on now and next in each column (TT-5).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { festivalBySlug, nowOf } from '../../../../timetable'

export default defineRoute({ public: true, rateLimit: 'default' }, async (event, { actor }) => nowOf(await festivalBySlug(getRouterParam(event, 'slug', { decode: true }) ?? '', actor)))
