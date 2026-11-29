// The Donation panel in the till (FR-15, D1): a gift alone or beside tickets and a drink. What prepare
// makes is let go by the settlement handler's release.
import type { DeskBasket } from '#modules/payments'
import { deskAttach, deskPrepare, deskSummary } from '../../desk'

export default {
  label: 'fundraising.desk.label',
  tab: 'fundraising.desk.tab',
  ability: 'fundraising.donation.take',
  order: 40, // not-policy: after the panels that sell things
  icon: 'i-lucide-hand-heart',
  panel: 'FundraisingTillPanel',
  prepare: deskPrepare,
  attach: deskAttach,
  summary: deskSummary,
} satisfies DeskBasket
