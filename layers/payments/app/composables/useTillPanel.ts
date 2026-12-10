// A till panel's side of its contract with the till (docs/kit/README.md, "Till panels"). The till holds
// each panel's sale as its `modelValue` and may change it from outside: a linked device or a payment
// picked up after a reload gives the panel a sale it did not say, and the till empties every panel
// when a sale ends. The panel says its sale here, and is told of those two things.
import { watch } from 'vue'

export interface TillPanelEmptied {
  /** A payment was being taken: the customer has paid, rather than the seller clearing the sale. */
  paid: boolean
  /** The till emptied the panel, rather than the panel's own word that it holds nothing coming back. */
  byTill: boolean
}

export interface TillPanelEvents<Sale> {
  /** A sale the panel did not say, to take up in place of its own. */
  given?: (sale: Sale) => void
  /** The panel holds nothing now; also heard when a payment starts or ends while it holds nothing. */
  emptied?: (how: TillPanelEmptied) => void
}

const NOTHING = 'null'

export function useTillPanel<Sale extends object>(
  props: { readonly modelValue: unknown, readonly locked: boolean },
  emit: (event: 'update:modelValue', value: Sale | null) => void,
  on: TillPanelEvents<Sale> = {},
) {
  // What the panel last said, so a value from elsewhere can be told from its own coming back.
  let lastSaid = NOTHING
  const holds = (value: unknown): value is Sale => value !== null && value !== undefined && typeof value === 'object'
  /** Whether a value is a sale this panel did not say. */
  const fromElsewhere = (value: unknown): value is Sale => holds(value) && JSON.stringify(value) !== lastSaid
  /** States the panel's sale to the till, or null for nothing. */
  function say(sale: Sale | null) {
    lastSaid = sale === null ? NOTHING : JSON.stringify(sale)
    emit('update:modelValue', sale)
  }
  watch(() => [props.modelValue, props.locked] as const, ([now], [, wasLocked]) => {
    if (now !== null && now !== undefined) {
      if (fromElsewhere(now)) on.given?.(now)
      return
    }
    const byTill = lastSaid !== NOTHING
    lastSaid = NOTHING
    on.emptied?.({ paid: wasLocked, byTill })
  })
  return { say, fromElsewhere }
}
