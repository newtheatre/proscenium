// Reports owed to funders that are overdue or due within the reminder notice (GR6): the console home card's count.
import { can, today, useSetting, type Actor } from '#kit'
import { addDays } from '#kit/clock'
import { reportsDue } from '../../grant-reports'

export default {
  async value(actor: Actor) {
    if (!(await can(actor, 'fundraising.grant.manage')).allowed) return 0
    const notice = await useSetting('fundraising.grants.report-notice') as number
    const by = addDays(await today(), Math.ceil(notice / 86_400)) // not-policy: seconds in a day
    return (await reportsDue()).filter(r => r.dueOn <= by).length
  },
}
