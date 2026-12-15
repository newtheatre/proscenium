// Contract for payments.checkout-extra (Fundraising specification, part 4): something optional a
// module offers in another module's online payment, such as a gift beside tickets. It rides in the
// same intent as its own part; with no contributor, an owner's checkout is unchanged.
import type { UnitView } from '#kit'

/** The payment being built: whose checkout it is, what it comes to so far, and the buyer if known. */
export interface CheckoutContext {
  owner: { module: string, record: string }
  amountMinor: number
  currency: string
  accountId: string | null
  /** The address a signed-out buyer typed: an extra treats them as a guest by it, not as the account it matches. */
  guestEmail?: string | null
}

/** What the checkout shows for an extra: a heading, a component and its place. */
export interface CheckoutOffer {
  /** The heading, already in the buyer's words. */
  label: string
  /**
   * The component, by name: a file in the contributing layer's `app/checkout-extras/` folder, which
   * Payments registers globally. It takes `modelValue` (the input, or null for none), `amountMinor`
   * (the owner's amount so far) and `locked`, and emits `update:modelValue`.
   */
  panel: string
  order?: number
}

export interface CheckoutExtra {
  /** Whether to offer the extra in this payment, and how. Reads only. */
  offer: (context: CheckoutContext) => Promise<CheckoutOffer | null>
  /** The extra's line for the basket and its amount, or null for none chosen. Reads only. */
  summary: (input: unknown, context: CheckoutContext) => Promise<{ label: string, amountMinor: number } | null>
  /**
   * Adds the extra's record to the unit, unpaid, and says whose it is and how much (above zero), or
   * null when the buyer chose none. Called in the batch that creates the intent.
   */
  prepare: (unit: UnitView, input: unknown, context: CheckoutContext) => Promise<{ owner: { module: string, record: string }, amountMinor: number } | null>
  /** Called once the intent is in the batch, for an owner that keeps on its record which payment it waits for. */
  attach?: (unit: UnitView, record: string, intentId: string) => Promise<void> | void
  /** The line the owner shows on its confirmation page and email, for the record `prepare` named. Reads only. */
  confirmationLine: (record: string) => Promise<{ label: string, amountMinor: number } | null>
}
