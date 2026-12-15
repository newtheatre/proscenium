// Companies' settlements as invoice or bill lines (IE-25): lines to draft and the entries on posting.
import type { UnitView } from '#kit'
import { settlementEntries, settlementLines } from '../../settlement-invoice'

export default {
  lines: (sourceType: string, sourceId: string) => settlementLines(sourceType, sourceId),
  entries: (_unit: UnitView, posting: { sourceId: string, key: string, amountMinor: number }) => settlementEntries(posting),
}
