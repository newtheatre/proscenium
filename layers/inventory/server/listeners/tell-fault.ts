// A fault opened or reopened: the department's leads hear once, after it commits, whether it is unsafe.
import { defineListener } from '#kit'
import { faultReported } from '../fault-telling'

export default defineListener(async (event, unit) => {
  await faultReported(unit, (event.payload as { faultId: string }).faultId, event.id)
})
