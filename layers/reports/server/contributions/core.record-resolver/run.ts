// A copy of a report: the report's name as it was asked, and its page.
import { first, siteWords } from '#kit'
import type { RecordResolver } from '#modules/core'
import type { Words } from '../../../shared/reports'

export default {
  async resolve(id) {
    const row = await first<{ question: string }>('SELECT question FROM reports_runs WHERE id = ?', id)
    if (!row) return null
    const name = (JSON.parse(row.question) as { name?: Words }).name
    const title = !name ? '' : 'key' in name ? siteWords()(name.key) : name.text
    return { title, to: `/console/reports/runs/${id}` }
  },
} satisfies RecordResolver
