// COM-26: the list's subscribed people as a CSV file for the theatre's own newsletter tool: the
// address, how they joined, since when, the wording version and a fresh manage link for each.
import { getRouterParam } from 'nuxt/server'
import { defineRoute, localDate } from '#kit'
import { toCsv } from '#modules/core'
import { EXPORT_LIMIT, exportSubscribers } from '../../../../../subscribers'

// The file is for another tool, so its headings stay in English whatever the site's language.
const COLUMNS = [{ key: 'address', label: 'Email' }, { key: 'source', label: 'Joined by' }, { key: 'since', label: 'Since' }, { key: 'wordingVersion', label: 'Wording version' }, { key: 'manage', label: 'Manage link' }]

export default defineRoute({ ability: 'communications.subscriber.export', record: e => ['communications.list', getRouterParam(e, 'id', { decode: true })], rateLimit: 'export' }, async (event, { unit }) => {
  const listId = getRouterParam(event, 'id', { decode: true }) ?? ''
  const rows = await exportSubscribers(listId)
  unit.audit({ action: 'export', record: ['communications.list', listId], ability: 'communications.subscriber.export', detail: { rows: rows.length, limit: EXPORT_LIMIT } })
  event.res.headers.set('content-type', 'text/csv; charset=utf-8')
  event.res.headers.set('content-disposition', 'attachment; filename="subscribers.csv"')
  const lines = []
  for (const r of rows) lines.push({ ...r, since: await localDate(r.since) })
  return toCsv(lines, COLUMNS)
})
