// The till's payment step: the ways to pay, one press each, what the seller says about the one picked
// (cash handed over, a reader, a note), and paying, cancelling or giving back what was taken.
import type { Ref } from 'vue'
import type { ButtonProps } from '@nuxt/ui'
import { byRank, methodKey as key, needsReader, quickNotes, type Offer } from '../../shared/till'
import type { TillBasket } from './usePaymentsTillBasket'
import { SAVINGS } from './usePaymentsTillBasket'
import type { TillSale } from './usePaymentsTillSale'
import type { TillMoney } from './usePaymentsTillSaleState'
import type { TillRefusal } from './usePaymentsTillSession'
import type { TillSplit } from './usePaymentsTillSplit'

export interface TillPaymentOptions {
  sale: TillSale
  basket: TillBasket
  split: TillSplit
  money: TillMoney
  refusal: Ref<TillRefusal | null>
}

const attested = (m: Offer) => m.method === 'cash' || m.method.endsWith('_attested')
// A way to pay that needs nothing more from the seller starts as soon as it is pressed.
const direct = (m: Offer) => !attested(m) && !needsReader(m)

/** The ways to pay on offer, how each is named, and the one picked with what the seller says of it. */
function useTillWays(o: TillPaymentOptions) {
  const { t } = useT()
  const methods = computed(() => byRank(o.sale.offered.value?.methods ?? []))
  const chosen = computed(() => methods.value.find(m => key(m) === o.sale.choice.value))
  // A way to pay is named by its method alone ("Card", "Other"); the provider's name is in its tooltip,
  // and joins the name only where two providers offer the same method.
  const plainName = (m: Offer) => t(`payments.screens.till.method.${m.method}`)
  const shared = (m: Offer) => methods.value.filter(other => plainName(other) === plainName(m)).length > 1
  const methodLabel = (m: Offer) => (shared(m) ? `${plainName(m)} · ${m.label}` : plainName(m))
  const tendered = ref<number | undefined>(undefined)
  const tenderedMinor = computed(() => (tendered.value === undefined || tendered.value === null ? undefined : o.money.toMinor(tendered.value)))
  // What this payment takes: the paying person's share in a split sale, otherwise all that is due.
  const taken = computed(() => o.split.payingFor.value?.amountMinor ?? o.sale.due.value)
  // The change, shown while the cash is typed; nothing while the box is empty.
  const change = computed(() => (tenderedMinor.value === undefined ? null : tenderedMinor.value - taken.value))
  // Quick amounts handed over: the exact sum and the next notes up.
  const quickTender = computed(() => quickNotes(taken.value, o.money.toMinor))
  const tender = (minor: number) => { tendered.value = o.money.toMajor(minor) }
  // What an "other" payment was, such as a voucher number or an invoice.
  const otherNote = ref('')
  const readerId = ref<string | undefined>(undefined)
  // Never ticked for the seller: only they can say the card was tapped (PAY-09).
  const contactless = ref(false)
  watch(chosen, (m) => {
    tendered.value = undefined
    otherNote.value = ''
    contactless.value = false
    readerId.value = m?.readers?.length === 1 ? m.readers[0]!.id : undefined
  })
  /** Back from the way picked to the ways, or to the people of a split sale. */
  function back() {
    o.sale.pick(undefined)
    o.split.paying.value = null
  }
  return { methods, chosen, shared, methodLabel, tendered, tenderedMinor, taken, change, quickTender, tender, otherNote, readerId, contactless, back }
}
type TillWays = ReturnType<typeof useTillWays>

/** Paying the way picked, with what the seller said of it. */
function useTillPay(o: TillPaymentOptions, ways: TillWays) {
  const route = useRoute()
  async function pay(succeeded = true) {
    const m = ways.chosen.value
    if (!o.sale.sale.value || !m) return
    const sent = await o.sale.pay(m, { attested: attested(m), succeeded, tenderedMinor: ways.tenderedMinor.value, note: ways.otherNote.value.trim() || undefined, readerId: ways.readerId.value, contactless: ways.contactless.value, returnTo: route.path })
    if (sent) ways.contactless.value = false
  }
  return { pay }
}

/** A way to pay pressed: picked, and paid at once where it needs nothing more from the seller. */
function useTillPresses(o: TillPaymentOptions, pay: () => Promise<void>) {
  const { sale } = o.sale
  async function choose(m: Offer) {
    o.sale.pick(key(m))
    await nextTick()
    if (direct(m)) await pay()
  }
  /** One press from the receipt: makes the sale, then pays this way. */
  async function payWith(m: Offer) {
    await o.sale.takePayment()
    if (!sale.value) return
    await choose(m)
  }
  /** One person pays their share this way; the first press makes the sale with the plan. */
  async function payPerson(position: number, m: Offer) {
    o.split.paying.value = position
    if (!sale.value) await o.sale.takePayment()
    if (!sale.value) {
      o.split.paying.value = null
      return
    }
    await choose(m)
  }
  return { choose, payWith, payPerson }
}

/** Ending a sale before it is paid, once the seller has confirmed it. */
function useTillStop(o: TillPaymentOptions, waiting: Ref<boolean>) {
  const { t } = useT()
  const { confirm, confirmTicked } = useConfirm()
  const { sale, payment } = o.sale
  const { money } = o.money
  async function cancel() {
    if (!sale.value) return
    // Emptying the basket is ticked by default (Matt, 18 November): mostly the customer has gone.
    const ok = await confirmTicked({
      verb: t('payments.screens.till.cancel-verb'),
      thing: money(sale.value.amountMinor),
      consequence: waiting.value ? t('payments.screens.till.cancel-waiting') : t('payments.screens.till.cancel-consequence'),
      button: t('payments.screens.till.cancel-button'),
      tick: { label: t('payments.screens.till.cancel-empty'), ticked: true },
    })
    if (ok) await o.sale.cancel(ok.ticked)
  }
  async function giveBack() {
    if (!sale.value) return
    const ok = await confirm({
      verb: t('payments.screens.till.give-back-verb'),
      thing: money(payment.value?.paidMinor ?? 0),
      consequence: t('payments.screens.till.give-back-consequence'),
      button: t('payments.screens.till.give-back-button'),
    })
    if (ok) await o.sale.giveBack()
  }
  return { cancel, giveBack }
}

export function usePaymentsTillPayment(o: TillPaymentOptions) {
  const { t } = useT()
  const ways = useTillWays(o)
  const { result, payment } = o.sale
  const { stale, summing, summary } = o.basket
  const waiting = computed(() => result.value?.kind === 'waiting' || result.value?.kind === 'handoff' || !!payment.value?.waiting)
  // The same size: half the width each on a phone, each as wide as the wider from sm up (see its ui).
  const waitingActions = computed<ButtonProps[]>(() => [
    ...(result.value?.kind === 'handoff' ? [{ label: t('payments.screens.test.open'), to: result.value.url, external: true, size: 'sm' as const, class: 'justify-center' }] : []),
    { label: t('payments.screens.test.check'), size: 'sm', color: 'neutral', variant: 'outline', class: 'justify-center', onClick: () => o.sale.check() },
  ])
  // Payment can start once the server has agreed the total; a panel may need the receipt's email
  // before its part is paid for, and a split sale asks each person.
  const payable = computed(() => o.basket.groups.value.some(g => g.id !== SAVINGS) && !stale.value && !summing.value && !!summary.value && summary.value.amountMinor > 0
    && (!o.basket.receiptNeeded.value || o.split.splitting.value || !!o.split.receiptTo.value[0]))
  const { pay } = useTillPay(o, ways)
  return { ...ways, pay, ...useTillPresses(o, () => pay()), ...useTillStop(o, waiting), waiting, waitingActions, payable }
}

export type TillPayment = ReturnType<typeof usePaymentsTillPayment>
