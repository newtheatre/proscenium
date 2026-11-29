// PD-25: when hired scripts and scores go back, on the production's schedule until they are returned.
import { all } from '#kit'
import { dayBounds } from '#modules/core'
import type { ScheduleSource } from '../../points/schedule-entry'

export default {
  label: 'productions.schedule.sources.materials',
  ability: 'productions.licence.view',
  async read(productionId, from, to) {
    const rows = await all<{ description: string, dueBackOn: string }>(
      `SELECT m.description, m.due_back_on AS dueBackOn FROM productions_licence_materials m JOIN productions_licences l ON l.id = m.licence_id
       WHERE l.production_id = ? AND m.returned_on IS NULL AND m.due_back_on BETWEEN ? AND ? ORDER BY m.due_back_on`, productionId, from, to)
    return Promise.all(rows.map(async r => ({ at: (await dayBounds(r.dueBackOn)).start, title: r.description, kind: 'materials-due' })))
  },
} satisfies ScheduleSource
