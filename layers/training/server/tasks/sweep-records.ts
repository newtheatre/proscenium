// Daily at 06:00 (L3, H2): warns people whose training is about to run out, announces lapses, and
// reads step sources again for people with progress on an activity step. It decides nothing, and
// each item is its own unit and told once, so running it twice tells nobody twice.
import { defineTask, inOwnUnits } from '#kit'
import { peopleToSweep, readActivity } from '../activity'
import { announceLapse, dueLapses, dueWarnings, warnExpiring } from '../lapsing'

const PAGES = 20 // not-policy: a bound on one run; the next run carries on

export default defineTask(async () => {
  for (let page = 0; page < PAGES; page++) {
    const due = await dueWarnings()
    if (!due.length || !await inOwnUnits(due, warnExpiring, { event: 'training.sweep-failed', what: 'warning' })) break
  }
  for (let page = 0; page < PAGES; page++) {
    const due = await dueLapses()
    if (!due.length || !await inOwnUnits(due, announceLapse, { event: 'training.sweep-failed', what: 'lapse' })) break
  }
  await inOwnUnits(await peopleToSweep(), (unit, p) => readActivity(unit, p.accountId, { courseId: p.courseId }), { event: 'training.sweep-failed', what: 'activity' })
})
