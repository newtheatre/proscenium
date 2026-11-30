// S8 Subscribers: the list's binding. Search is by the person through findAccounts, or by a whole
// address for someone who joined signed out, so the route applies it.
import { defineListSource } from '#kit'
import { subscriptions } from '../db/schema'
import { subscribersList } from '../../shared/lists'

export default defineListSource(subscribersList, {
  table: subscriptions,
  filters: {
    state: { column: 'state' },
    source: { column: 'source' },
  },
  sorts: {
    since: { columns: ['updatedAt'], bounded: 10_000 }, // not-policy: the deepest a list pages
  },
  search: { name: false, state: false, source: false, since: false },
})
