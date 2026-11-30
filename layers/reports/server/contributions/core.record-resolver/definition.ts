// A saved report: its name and its page.
import { first } from '#kit'
import type { RecordResolver } from '#modules/core'

export default {
  async resolve(id) {
    const row = await first<{ name: string }>('SELECT name FROM reports_definitions WHERE id = ?', id)
    return row ? { title: row.name, to: `/console/reports/${id}` } : null
  },
} satisfies RecordResolver
