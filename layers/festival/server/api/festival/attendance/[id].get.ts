// C6: a festival's attendance by day, space, collection and production (FE-23, AT-2).
import { getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { attendanceOf } from '../../../attendance'
import { festivalById } from '../../../festivals'

export default defineRoute({ ability: 'festival.attendance.view', rateLimit: 'default' }, async event => attendanceOf(await festivalById(getRouterParam(event, 'id', { decode: true }))))
