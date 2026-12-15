// A season's name and its record page, for the command palette and record fields.
import { first } from '#kit'
import type { RecordResolver } from '../../points/record-resolver'

export default {
  async resolve(id) {
    const row = await first<{ name: string }>('SELECT name FROM core_seasons WHERE id = ?', id)
    return row ? { title: row.name, to: `/console/programme/seasons/${id}` } : null
  },
} satisfies RecordResolver
