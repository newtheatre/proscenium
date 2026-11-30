// P1: a festival's home, its days and columns, once announced (TT-1); before then, only to previewers.
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { festivalBySlug, festivalHome } from '../../../../timetable'

export default defineRoute({ public: true, rateLimit: 'default' }, async (event, { actor }) => festivalHome(await festivalBySlug(getRouterParam(event, 'slug', { decode: true }) ?? '', actor)))
