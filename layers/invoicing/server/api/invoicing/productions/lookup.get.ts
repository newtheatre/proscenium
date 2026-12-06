// Productions for the Invoices list's filter: those an invoice line is for, found by title (?q=),
// or turned from ids into titles (?ids=).
import { getQuery } from 'nuxt/server'
import { all, defineRoute } from '#kit'

const MOST = 25 // not-policy: as many as a picker shows

export default defineRoute({ ability: 'invoicing.invoice.view', rateLimit: 'default' }, async (event) => {
  const query = getQuery(event) as Record<string, string | undefined>
  const ids = (query.ids ?? '').split(',').filter(Boolean)
  if (ids.length) {
    return { rows: await all<{ value: string, label: string }>('SELECT id AS value, title AS label FROM core_productions WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(ids)) }
  }
  const rows = await all<{ value: string, label: string }>(
    `SELECT p.id AS value, p.title AS label FROM core_productions p
      WHERE p.id IN (SELECT production_id FROM invoicing_lines WHERE production_id IS NOT NULL) AND instr(lower(p.title), lower(?))
      ORDER BY p.title LIMIT ${MOST}`,
    (query.q ?? '').trim())
  return { rows }
})
