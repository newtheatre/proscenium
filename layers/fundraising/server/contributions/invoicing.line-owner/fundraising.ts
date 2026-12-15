// Fundraising's sponsorships as invoice lines (FR-32, IE-26): lines to draft and the entries on issue or credit.
import type { UnitView } from '#kit'
import { sponsorshipEntries, sponsorshipLines } from '../../sponsorship-money'

export default {
  lines: (sourceType: string, sourceId: string) => sponsorshipLines(sourceType, sourceId),
  entries: (_unit: UnitView, posting: { sourceType: string, sourceId: string, key: string, netMinor: number, action: 'issue' | 'credit' }) => sponsorshipEntries(posting),
}
