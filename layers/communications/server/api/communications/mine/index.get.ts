// S12, S13 (COM-06): the signed-in person's lists, a side at a time.
import { getQuery } from 'nuxt/server'
import { defineRoute } from '#kit'
import { myLists } from '../../../mine'

export default defineRoute({ ability: 'signed-in', rateLimit: 'default' }, async (event, { actor }) => myLists(actor, String(getQuery(event).locale ?? 'en-GB')))
