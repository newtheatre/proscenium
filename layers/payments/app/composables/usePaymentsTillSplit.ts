// Splitting the bill by item (Matt, 18 November 2026): each item on the receipt is given to a person,
// and each person pays for their own items, so nobody types an amount. One item cannot be split.
import type { Ref } from 'vue'
import type { ReceiptTo } from '../components/PaymentsReceiptTo.vue'
import { planSplit, unitsOf, type Share, type Totals } from '../../shared/till'

export interface TillSplitOptions {
  summary: Ref<Totals | null>
  /** A payment is being taken: its people are then the server's. */
  locked: () => boolean
  /** The people of the payment being taken, with who has paid. */
  shares: () => Share[] | undefined
}

/** Where a receipt goes, as the server takes it. */
export const destination = (to: ReceiptTo | undefined) => (!to ? undefined : 'accountId' in to ? { accountId: to.accountId } : { email: to.email })

export function usePaymentsTillSplit(o: TillSplitOptions) {
  const splitting = ref(false)
  const units = computed(() => unitsOf(o.summary.value?.panels ?? []))
  const canSplit = computed(() => units.value.length >= 2)
  // Who pays for each unit, by person number, and how many people there are.
  const people = ref(2)
  const owners = ref<number[]>([])
  // Who each receipt goes to: 0 for a whole sale, or each person of a split one. Kept on the screen
  // only, never on the device; the receipt carries any tickets too, so there is no other email box.
  const receiptTo = ref<Record<number, ReceiptTo | undefined>>({})
  /** Split, before anything is taken: the items are shared out between two people to start with. */
  function startSplit(on: boolean) {
    splitting.value = on
    people.value = 2
    owners.value = units.value.map((_, i) => (i % 2) + 1)
    receiptTo.value = on ? { 1: receiptTo.value[0] } : { 0: receiptTo.value[1] }
  }
  // When the receipt changes while splitting, a new item goes to the first person.
  watch(() => units.value.map(u => `${u.basket} ${u.line}`).join('|'), (now, before) => {
    if (!splitting.value || o.locked() || now === before) return
    owners.value = units.value.map((_, i) => Math.min(owners.value[i] ?? 1, people.value))
  })
  // Each person's items and amount, worked out as the server will; everyone must have something to pay for.
  const plan = computed(() => planSplit(units.value, owners.value, people.value))
  const planIncomplete = computed(() => splitting.value && plan.value.some(p => p.amountMinor <= 0))
  /** The people paying: the plan before the sale is made, then the server's, with who has paid. */
  const persons = computed<Share[]>(() => {
    const shares = o.shares()
    if (shares?.length) return shares
    return splitting.value ? plan.value.map(p => ({ position: p.position, amountMinor: p.amountMinor, items: p.items.map(i => ({ label: i.label, quantity: i.quantity, amountMinor: i.amountMinor })), paid: false })) : []
  })
  const isSplit = computed(() => persons.value.length > 0)
  // The person whose payment is being taken now.
  const paying = ref<number | null>(null)
  const payingFor = computed(() => persons.value.find(p => p.position === paying.value) ?? null)
  /** Who a payment is for: the paying person's share and receipt, or the whole sale's receipt. */
  const splitOf = () => (isSplit.value && paying.value !== null
    ? { split: paying.value, receipt: destination(receiptTo.value[paying.value]) }
    : { receipt: destination(receiptTo.value[0]) })
  /** What the server makes the sale with: who pays for which items. */
  const splitsOf = () => (splitting.value ? plan.value.map(p => ({ items: p.items.map(i => ({ basket: i.basket, line: i.line, quantity: i.quantity })) })) : undefined)
  return { splitting, units, canSplit, people, owners, receiptTo, startSplit, plan, planIncomplete, persons, isSplit, paying, payingFor, splitOf, splitsOf }
}

export type TillSplit = ReturnType<typeof usePaymentsTillSplit>
