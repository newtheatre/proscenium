// Daily (BAR-27): the holder of a staff tab older than bar.tabs.staff-reminder-after is reminded, then
// once a week until it is paid. The week is in the dedupe key, so a run twice in a day sends once.
import { all, dayInWords, defineTask, localDate, nowMs, useSetting } from '#kit'
import { notify } from '#modules/core'
import { say } from '../tabs'

const WEEK = 7 * 86_400_000 // not-policy: part 3's weekly reminder

export default defineTask(async (unit) => {
  const after = (await useSetting('bar.tabs.staff-reminder-after') as number) * 1000 // not-policy: seconds to milliseconds
  const now = nowMs()
  const due = await all<{ id: string, holder: string, total: number, currency: string, opened: number }>(
    `SELECT id, holder_account AS holder, total_minor AS total, currency, opened_at AS opened FROM bar_tabs
      WHERE kind = 'staff' AND state = 'open' AND total_minor > 0 AND holder_account IS NOT NULL AND opened_at <= ?`,
    now - after,
  )
  if (!due.length) return
  const to = await Promise.all(due.map(async t => ({
    accountId: t.holder,
    dedupeKey: `${t.id}:${Math.floor((now - t.opened - after) / WEEK)}`,
    variables: { total: say(t.total, t.currency), since: dayInWords(await localDate(t.opened)) },
  })))
  await notify(unit, 'bar.staff-tab-reminder', { to })
})
