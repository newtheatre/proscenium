// A person's download holds their bar tabs and what was on them: staff tabs they hold, and floating
// tabs whose receipt went to one of their verified addresses (matched by digest; BAR-28).
import { tabsForDownload } from '../../tab-history'

export default {
  async export(subject: { accountId: string, emails: string[] }) {
    const tabs = await tabsForDownload(subject.accountId, subject.emails)
    if (!tabs.length) return []
    return [{ path: 'bar-tabs.json', title: 'Your bar tabs and what was on them', bytes: JSON.stringify(tabs.map(t => ({ ...t, openedAt: new Date(t.openedAt).toISOString(), closedAt: t.closedAt ? new Date(t.closedAt).toISOString() : null })), null, 2) }]
  },
}
