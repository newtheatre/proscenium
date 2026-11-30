// Everyone booked for one performance, for a notice about it (Communications' part 4).
// Being booked is itself the reason to be told; Communications checks the seller's ability on it.
import { ON_PERFORMANCE, holdsTicket, ticketHolderCount, ticketHolderPage } from '../../ticket-holders'

export default {
  label: 'box-office.audience.ticket-holders-of-performance',
  side: 'audience' as const,
  parameters: { performance: { kind: 'record' as const, type: 'core.performance' } },
  notices: true,
  ability: 'box-office.order.sell',
  abilityOn: 'performance',
  count: (params: Record<string, string | number | undefined>) => ticketHolderCount(ON_PERFORMANCE, String(params.performance)),
  page: (params: Record<string, string | number | undefined>, cursor: string | null) => ticketHolderPage(ON_PERFORMANCE, String(params.performance), cursor),
  includes: (params: Record<string, string | number | undefined>, accountId: string) => holdsTicket(ON_PERFORMANCE, String(params.performance), accountId),
}
