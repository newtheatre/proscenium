// The people waiting for seats at one performance, for a notice about it (Communications' part 4).
// A place has no account, so each is an email subject, and the source serves notices only, never marketing.
import { waitingCount, waitingPage } from '../../waiting-list'

export default {
  label: 'box-office.audience.waiting-list-of-performance',
  side: 'audience' as const,
  parameters: { performance: { kind: 'record' as const, type: 'core.performance' } },
  notices: true,
  ability: 'box-office.waitlist.manage',
  abilityOn: 'performance',
  count: (params: Record<string, string | number | undefined>) => waitingCount(String(params.performance)),
  page: (params: Record<string, string | number | undefined>, cursor: string | null) => waitingPage(String(params.performance), cursor),
}
