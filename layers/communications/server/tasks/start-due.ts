// Every five minutes: each scheduled campaign that is due gets its start job (part 3).
import { defineTask } from '#kit'
import { startDue } from '../engine'

export default defineTask(async (unit) => {
  await startDue(unit)
})
