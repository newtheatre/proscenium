// S8 Subscribers (COM-11): who is on a list, by state and how they joined. Each load is an audited read.
import { getQuery, getRouterParam } from 'nuxt/server'
import { defineRoute } from '#kit'
import { readSubscribers } from '../../../../../subscribers'

export default defineRoute({ ability: 'communications.subscriber.read', record: e => ['communications.list', getRouterParam(e, 'id', { decode: true })], rateLimit: 'default' }, async (event, { actor, unit }) =>
  readSubscribers(getRouterParam(event, 'id', { decode: true }) ?? '', getQuery(event) as Record<string, string | string[] | undefined>, actor, unit.view()))
