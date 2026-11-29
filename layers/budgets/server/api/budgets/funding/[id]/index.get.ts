// One funding award, for a contact of its company (BC-39).
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { myView, requireMyAward } from '../../../../awards-mine'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (event, { actor }) => ({ award: myView(await requireMyAward(actor, getRouterParam(event, 'id'))) }))
