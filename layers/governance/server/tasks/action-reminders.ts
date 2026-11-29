// Daily at 08:00 (X3, GV-29.2): reminders before due dates, then one overdue digest a person. Each
// person and each action is its own unit, so one failure stops nothing else.
import { defineTask, inOwnUnits } from '#kit'
import { byOwner, dueOverdue, dueReminders, markOverdueTold, remind, sendOverdue } from '../actions/reminders'

const PAGES = 20 // not-policy: a bound on one run; the next run carries on

export default defineTask(async () => {
  for (let page = 0; page < PAGES; page++) {
    const due = await dueReminders()
    if (!due.length || !await inOwnUnits(due, remind, { event: 'governance.actions-failed', what: 'reminder' })) break
  }
  for (let page = 0; page < PAGES; page++) {
    const due = await dueOverdue()
    if (!due.length) break
    await inOwnUnits(await byOwner(due), (unit, [accountId, actions]) => sendOverdue(unit, accountId, actions), { event: 'governance.actions-failed', what: 'digest' })
    if (!await inOwnUnits(due, markOverdueTold, { event: 'governance.actions-failed', what: 'overdue' })) break
  }
})
