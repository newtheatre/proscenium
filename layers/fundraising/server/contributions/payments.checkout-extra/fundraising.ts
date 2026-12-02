// A gift offered in another module's online payment (FR-14): its card, its basket line, its part and
// the line the owner's confirmation thanks the buyer with.
import type { CheckoutExtra } from '#modules/payments'
import { checkoutAttach, checkoutLine, checkoutOptions, checkoutPrepare, checkoutSummary } from '../../checkout'
import { say } from '../../say'

export default {
  async offer() {
    return await checkoutOptions(0) ? { label: say('fundraising.words.checkout-offer'), panel: 'FundraisingCheckoutGift', order: 10 } : null // not-policy: its place among extras
  },
  summary: checkoutSummary,
  prepare: checkoutPrepare,
  attach: checkoutAttach,
  confirmationLine: checkoutLine,
} satisfies CheckoutExtra
