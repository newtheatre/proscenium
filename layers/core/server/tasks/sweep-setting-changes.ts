// Daily: deletes settings history older than core.retention.setting-changes. A key's newest change
// is kept, since it says where the current value came from; the delete trigger refuses anything younger.
import { defineTask, nowMs, useSetting } from '#kit'

const MOST_ROWS = 10_000 // not-policy: one day's share, so a long backlog clears over several nights

export default defineTask(async (unit) => {
  const before = nowMs() - (await useSetting('core.retention.setting-changes') as number) * 1000 // not-policy: seconds to milliseconds
  unit.add({
    sql: `DELETE FROM core_setting_changes WHERE id IN (SELECT c.id FROM core_setting_changes c WHERE c.at < ?
      AND EXISTS (SELECT 1 FROM core_setting_changes n WHERE n.key = c.key AND n.at > c.at) ORDER BY c.at LIMIT ${MOST_ROWS})`,
    params: [before],
  })
  unit.audit({ action: 'delete', record: ['core.setting', 'core.retention.setting-changes'], detail: { sweptBefore: before } })
})
