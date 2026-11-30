// The bar's panel in the till (tab 3, "One payment for drinks, with or without tickets"): drinks on
// their own, or beside tickets on one payment. What prepare makes is let go by the settlement
// handler's release.
import type { DeskBasket } from '#modules/payments'
import { deskAttach, deskItems, deskPrepare, deskSummary } from '../../selling'
import { attachSettle, isSettling, isTab, prepareSettle, settleSummary } from '../../tab-settling'

export default {
  label: 'bar.desk.label',
  tab: 'bar.desk.tab',
  ability: 'bar.sale.sell',
  order: 10, // not-policy: after Box office's panel, before membership fees
  icon: 'i-lucide-wine',
  panel: 'BarTillPanel',
  livePanel: 'BarTillLivePanel',
  // A basket of drinks, or a bar tab being settled (BAR-25), which has no items to price again.
  prepare: (unit, context) => isSettling(context.input) ? prepareSettle(unit, context.input) : deskPrepare(unit, context),
  attach: (unit, record, intentId) => isTab(record) ? attachSettle(unit, record, intentId) : deskAttach(unit, record, intentId),
  summary: context => isSettling(context.input) ? settleSummary(context.input) : deskSummary(context),
  // Its lines, for the till to price with the rest of the sale (payments.pricing).
  items: async context => isSettling(context.input) ? [] : await deskItems(context),
} satisfies DeskBasket
