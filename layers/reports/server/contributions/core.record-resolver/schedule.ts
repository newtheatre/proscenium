// A schedule: the report it sends, and the schedules list, as a schedule has no page of its own.
import { first, siteWords } from '#kit'
import type { RecordResolver } from '#modules/core'
import { readyMadeReports } from '../../ready-made'

export default {
  async resolve(id) {
    const row = await first<{ definition_id: string | null, report_key: string | null, name: string | null }>(`SELECT s.definition_id, s.report_key, d.name
      FROM reports_schedules s LEFT JOIN reports_definitions d ON d.id = s.definition_id WHERE s.id = ?`, id)
    if (!row) return null
    const ready = row.report_key ? (await readyMadeReports()).find(r => r.report.id === row.report_key) : undefined
    return { title: row.name ?? (ready ? siteWords()(ready.report.label) : row.report_key ?? ''), to: '/console/reports/schedules' }
  },
} satisfies RecordResolver
