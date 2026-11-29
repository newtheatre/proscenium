// Daily: deletes audit entries and unit records older than core.retention.audit. Their delete
// triggers refuse a row younger than the setting's floor, so a wrong setting cannot empty the trail.
import { defineTask, nowMs, useSetting } from '#kit'

const MOST_ROWS = 10_000 // not-policy: one day's share, so a long backlog clears over several nights

export default defineTask(async (unit) => {
  const before = nowMs() - (await useSetting('core.retention.audit') as number) * 1000 // not-policy: seconds to milliseconds
  for (const table of ['core_audit', 'core_audit_units'])
    unit.add({ sql: `DELETE FROM ${table} WHERE id IN (SELECT id FROM ${table} WHERE at < ? ORDER BY at LIMIT ${MOST_ROWS})`, params: [before] })
  unit.audit({ action: 'delete', record: ['core.setting', 'core.retention.audit'], detail: { sweptBefore: before } })
})
