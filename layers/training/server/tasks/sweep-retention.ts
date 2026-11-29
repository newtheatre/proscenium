// Daily at 03:30 (part 2): ended training records lose their free text and old evidence goes. Each run
// takes a share and is safe to repeat, so a missed run only delays it.
import { defineTask } from '#kit'
import { sweepRetention } from '../retention'

export default defineTask(async (unit, { dueAt }) => sweepRetention(unit, dueAt))
