// Weekly: declined and withdrawn entries past the retention period are deleted (PP-24).
import { defineTask } from '#kit'
import { sweepUnsuccessful } from '../retention'

export default defineTask(async (unit) => {
  await sweepUnsuccessful(unit)
  unit.audit({ action: 'delete', record: ['core.task', 'programme-planning.sweep-unsuccessful'] })
})
