// Everyone booked for any of a production's performances, for a notice about it (Communications' part 4).
// Being booked is itself the reason to be told; Communications checks the seller's ability on it.
import { ON_PRODUCTION, holdsTicket, ticketHolderCount, ticketHolderPage } from '../../ticket-holders'

export default {
  label: 'box-office.audience.ticket-holders-of-production',
  side: 'audience' as const,
  parameters: { production: { kind: 'record' as const, type: 'core.production' } },
  notices: true,
  ability: 'box-office.order.sell',
  abilityOn: 'production',
  count: (params: Record<string, string | number | undefined>) => ticketHolderCount(ON_PRODUCTION, String(params.production)),
  page: (params: Record<string, string | number | undefined>, cursor: string | null) => ticketHolderPage(ON_PRODUCTION, String(params.production), cursor),
  includes: (params: Record<string, string | number | undefined>, accountId: string) => holdsTicket(ON_PRODUCTION, String(params.production), accountId),
}
