// The till's payment step: the ways to pay, one press each, what the seller says about the one picked
// (cash handed over, a reader, a note), and paying, cancelling or giving back what was taken.
import type { Ref } from 'vue'
import type { ButtonProps } from '@nuxt/ui'
import { byRank, methodKey as key, needsReader, quickNotes, type Offer } from '../../shared/till'
import type { TillBasket } from './usePaymentsTillBasket'
import { SAVINGS } from './usePaymentsTillBasket'
import { TILL_TOAST, type TillMoney, type TillSale } from './usePaymentsTillSale'
import type { TillRefusal } from './usePaymentsTillSession'
import type { TillSplit } from './usePaymentsTillSplit'

type Next = { kind: 'redirect' | 'handoff', url: string } | { kind: 'client-secret', secret: string } | { kind: 'waiting-for-reader' | 'none' }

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
    o.sale.choice.value = undefined
    o.split.paying.value = null
  }
  return { methods, chosen, shared, methodLabel, tendered, tenderedMinor, taken, change, quickTender, tender, otherNote, readerId, contactless, back }
}
type TillWays = ReturnType<typeof useTillWays>

/** Paying the way picked: an attested way (cash, or one the seller vouches for) or one a provider takes. */
function useTillPay(o: TillPaymentOptions, ways: TillWays) {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const route = useRoute()
  const { sale, taking, result, changeMinor } = o.sale
  const tapped = (m: Offer, succeeded: boolean) => (m.askContactless && succeeded && ways.contactless.value ? { contactless: true } : {})
  async function attest(m: Offer, succeeded: boolean) {
    const handed = m.method === 'cash' ? ways.tenderedMinor.value : undefined
    const answer = await $api<{ settled: boolean, unfulfilled: boolean, changeMinor: number }>(`/api/payments/intents/${sale.value!.intentId}/attest` as string, {
      method: 'POST',
      body: { providerAccountId: m.providerAccountId, method: m.method, ...o.split.splitOf(), tenderedMinor: handed, note: m.method === 'other_attested' ? ways.otherNote.value.trim() || undefined : undefined, succeeded: m.method === 'cash' ? undefined : succeeded, ...tapped(m, succeeded) },
      headers: { 'idempotency-key': sale.value!.key },
    })
    sale.value!.key = crypto.randomUUID()
    ways.contactless.value = false
    changeMinor.value = answer.changeMinor
    if (answer.unfulfilled) return o.sale.undone()
    if (!succeeded) result.value = { kind: 'declined' }
    await o.sale.check()
  }
  /** Starts a provider's payment; 'settled' when it settled at once, for the caller to ask after. */
  async function start(m: Offer): Promise<'settled' | undefined> {
    const started = await $api<{ next: Next, state: string, settled: boolean, unfulfilled: boolean }>(`/api/payments/intents/${sale.value!.intentId}/start` as string, {
      method: 'POST',
      // The SumUp app sends the seller back to this screen, which picks the sale up again (resume).
      body: { providerAccountId: m.providerAccountId, method: m.method, readerId: ways.readerId.value, ...o.split.splitOf(), returnTo: route.path, ...tapped(m, true) },
      headers: { 'idempotency-key': sale.value!.key },
    })
    sale.value!.key = crypto.randomUUID()
    ways.contactless.value = false
    if (started.unfulfilled) {
      o.sale.undone()
      return
    }
    if (started.settled) return 'settled'
    if (started.state === 'failed') {
      result.value = { kind: 'declined' }
      return
    }
    if (started.next.kind === 'handoff' || started.next.kind === 'redirect') {
      result.value = { kind: 'handoff', url: started.next.url }
      // Straight into the SumUp app; the Open button stays for a browser that holds the switch back.
      if (started.next.kind === 'handoff') window.location.assign(started.next.url)
    }
    else result.value = { kind: 'waiting' }
    o.sale.poll()
  }
  async function pay(succeeded = true) {
    const m = ways.chosen.value
    if (!sale.value || !m) return
    taking.value = true
    o.refusal.value = null
    result.value = null
    try {
      if (attested(m)) await attest(m, succeeded)
      // Asked after without waiting, so the button stops spinning while the answer comes.
      else if (await start(m) === 'settled') return o.sale.check()
    }
    catch (e) {
      sale.value!.key = crypto.randomUUID()
      o.refusal.value = toRefusal(e)
    }
    finally {
      taking.value = false
    }
  }
  return { pay }
}

/** A way to pay pressed: picked, and paid at once where it needs nothing more from the seller. */
function useTillPresses(o: TillPaymentOptions, pay: () => Promise<void>) {
  const { sale } = o.sale
  async function choose(m: Offer) {
    o.sale.choice.value = key(m)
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

/** Ending a sale before it is paid: cancelled, or, once part is paid, what was taken given back. */
function useTillStop(o: TillPaymentOptions, waiting: Ref<boolean>) {
  const { $api } = useNuxtApp()
  const { t } = useT()
  const toast = useToast()
  const { toRefusal } = useRefusal()
  const { confirm, confirmTicked } = useConfirm()
  const { sale, taking, payment } = o.sale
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
    if (!ok) return
    taking.value = true
    try {
      await $api(`/api/payments/intents/${sale.value.intentId}/cancel` as string, { method: 'POST', body: {} })
      if (ok.ticked) o.basket.emptyPanels()
      o.sale.ended()
    }
    catch (e) {
      o.refusal.value = toRefusal(e)
    }
    finally {
      taking.value = false
    }
  }
  // Paid in part, then the customer left (BO-35): each payment goes back the way it came. The seller
  // hands back cash and refunds on a standalone machine before confirming; a card the site took goes back by itself.
  async function giveBack() {
    if (!sale.value) return
    const ok = await confirm({
      verb: t('payments.screens.till.give-back-verb'),
      thing: money(payment.value?.paidMinor ?? 0),
      consequence: t('payments.screens.till.give-back-consequence'),
      button: t('payments.screens.till.give-back-button'),
    })
    if (!ok) return
    taking.value = true
    try {
      const out = await $api<{ handedBack: { amountMinor: number }[], sent: { amountMinor: number }[], unconfirmed: number }>(`/api/payments/intents/${sale.value.intentId}/give-back` as string, { method: 'POST', body: {} })
      const sum = (list: { amountMinor: number }[]) => list.reduce((total, l) => total + l.amountMinor, 0)
      const said = [
        out.handedBack.length ? t('payments.screens.till.given-back-by-hand', { amount: money(sum(out.handedBack)) }) : '',
        out.sent.length ? t('payments.screens.till.given-back-to-card', { amount: money(sum(out.sent)) }) : '',
        out.unconfirmed ? t('payments.screens.till.given-back-unconfirmed') : '',
      ].filter(Boolean).join(' ')
      o.sale.reset()
      o.sale.afterSale()
      o.basket.emptyPanels()
      toast.add({ id: TILL_TOAST, title: t('payments.screens.till.given-back'), description: said || undefined, color: 'success' })
    }
    catch (e) {
      o.refusal.value = toRefusal(e)
    }
    finally {
      taking.value = false
    }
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
