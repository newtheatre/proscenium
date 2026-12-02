// Check and pay's state (BO-10, BO-12, R-1, R-7): the basket held, what it comes to with any extras, and
// paying for it now, on this page or the provider's, or reserving it to pay on arrival.
import type { BookingDoneOutcome } from '../utils/booking'
import type { ExtraInput, ExtrasAdded } from '../components/BoxOfficeCheckoutExtras.vue'

type Timing = 'pay-now' | 'reserve' | 'buyer-chooses'
export interface CheckoutBasket { orderId: string, reference: string, state: string, expiresAt: number | null, currency: string, totalMinor: number, lines: { id: string, performanceId: string, bandId: string, ticketTypeId: string, amountMinor: number, listMinor?: number, pass?: string }[], passSales?: { name: string, priceName: string, amountMinor: number, fresh: boolean, reserveUnpaid: boolean }[], promo?: { code: string, savingMinor: number } | null, bookingFeeMinor?: number, extras?: { label: string, amountMinor: number }[], extendBy?: number | null }
export interface CheckoutPage { performance: { startsAt: number, venue: string }, production: { title: string, ageMin: number | null, ageRestricted: boolean }, timing: Timing, bands: { bandId: string, name: string, types: { ticketTypeId: string, name: string, unmet?: string }[] }[] }
export type CheckoutOutcome
  = | (BookingDoneOutcome & { state: 'confirmed', totalMinor: number })
    | (BookingDoneOutcome & { state: 'reserved' })
    | { state: 'confirm-email', expiresAt?: number }
    | { state: 'processing' }
interface CardStep { kind: 'client-secret', provider: string, secret: string, publishableKey: string }
type Refusal = ReturnType<typeof toRefusal>

/** The basket and what it comes to: the tickets, and any extras paying now adds. */
function useCheckoutState() {
  const { viewer } = useViewer()
  const remembered = ref<ReturnType<typeof recallBasket>>(null)
  const basket = ref<CheckoutBasket | null>(null)
  const page = ref<CheckoutPage | null>(null)
  const outcome = ref<CheckoutOutcome | null>(null)
  const refusal = ref<Refusal | null>(null)
  const busy = ref(false)
  // The card form, once the provider takes the card on this page; and whether we are asking if it paid.
  const card = ref<CardStep | null>(null)
  const checking = ref(false)
  const form = ref({ name: '', email: '', ageConfirmed: false })
  // Extras chosen beside the tickets, and what they add; once checkout has begun the basket says what rode with it.
  const extras = ref<ExtraInput[]>([])
  const added = ref<ExtrasAdded>({ lines: [], amountMinor: 0 })
  // The bot check was passed when the seats were held; the basket's token carries that to here.
  const headers = computed(() => ({ 'x-basket-token': remembered.value?.token ?? '' }))
  const free = computed(() => basket.value?.totalMinor === 0)
  const extraLines = computed(() => basket.value?.state === 'basket' ? added.value.lines : basket.value?.extras ?? [])
  // What paying now comes to: the tickets and any extras. Reserving takes the tickets only.
  const payMinor = computed(() => (basket.value?.totalMinor ?? 0) + extraLines.value.reduce((sum, l) => sum + l.amountMinor, 0))
  const canPay = computed(() => free.value || page.value?.timing !== 'reserve')
  // A pass that must be paid for when it is bought cannot wait on a reservation.
  const canReserve = computed(() => !free.value && page.value?.timing !== 'pay-now' && basket.value?.state === 'basket' && (basket.value.passSales ?? []).every(s => s.reserveUnpaid))
  const detailsNeeded = computed(() => !viewer.value.signedIn)
  // A production only for people over an age: the buyer says everyone using the tickets is.
  const ageMin = computed(() => page.value?.production.ageRestricted ? page.value.production.ageMin : null)
  const body = computed(() => ({ expectedTotalMinor: basket.value!.totalMinor, ...(ageMin.value !== null ? { ageConfirmed: form.value.ageConfirmed } : {}), ...(detailsNeeded.value ? { email: form.value.email.trim(), name: form.value.name.trim() || undefined } : {}) }))
  // With no extra chosen, the checkout sends exactly what it always has.
  const payBody = computed(() => extras.value.length ? { ...body.value, expectedTotalMinor: payMinor.value, extras: extras.value } : body.value)
  return { remembered, basket, page, outcome, refusal, busy, card, checking, form, extras, added, headers, free, extraLines, payMinor, canPay, canReserve, detailsNeeded, ageMin, body, payBody }
}
type CheckoutState = ReturnType<typeof useCheckoutState>

interface Details {
  /** Shows each problem beside its field; false while there is one. */
  valid: () => Promise<boolean>
  /** A refusal's problems with the buyer's details, said beside their fields. */
  refused: (refusal: Refusal | null) => void
}

/** Paying now, through the provider's card form or page, or reserving to pay on arrival. */
function useCheckoutPayment(s: CheckoutState, details: Details) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  // The address the confirmation link went to, said back so a mistyped one is noticed.
  const sentTo = ref('')
  function done(result: CheckoutOutcome) {
    if (result.state === 'confirm-email') sentTo.value = s.form.value.email.trim()
    s.outcome.value = result
    forgetBasket()
  }
  async function startCheckout(basket: CheckoutBasket): Promise<boolean> {
    const started = await $api<{ state: 'awaiting_payment' | 'confirmed', reference?: string, totalMinor?: number, expiresAt?: number, token?: string, accountLinkSent?: boolean }>(`/api/box-office/baskets/${encodeURIComponent(basket.orderId)}/checkout`, { method: 'POST', body: s.payBody.value, headers: s.headers.value })
    if (started.state === 'confirmed') {
      done({ state: 'confirmed', reference: started.reference!, totalMinor: started.totalMinor ?? 0, token: started.token, accountLinkSent: started.accountLinkSent })
      return true
    }
    s.basket.value = { ...basket, state: 'awaiting_payment', expiresAt: started.expiresAt ?? basket.expiresAt, extras: s.added.value.lines }
    return false
  }
  /** Asks the provider how to take the money, and goes that way: a card form here, or its own page. */
  async function goPay(basket: CheckoutBasket, token: string) {
    const next = await $api<{ next: { kind: string, url?: string }, settled: boolean }>(`/api/box-office/baskets/${encodeURIComponent(basket.orderId)}/pay`, { method: 'POST', body: {}, headers: { 'x-basket-token': token, 'idempotency-key': crypto.randomUUID() } })
    if (next.next.kind === 'client-secret') {
      s.card.value = next.next as unknown as CardStep
      return
    }
    if ((next.next.kind === 'redirect' || next.next.kind === 'handoff') && next.next.url) return navigateTo(next.next.url, { external: true })
    if (next.settled) return done({ state: 'confirmed', reference: basket.reference, totalMinor: s.payMinor.value })
    s.refusal.value = { code: 'box-office.basket.pay-unavailable', reason: t('box-office.basket.pay-unavailable'), remedy: s.canReserve.value ? t('box-office.basket.pay-unavailable-reserve') : undefined } as Refusal
  }
  async function pay() {
    if (!s.basket.value || !s.remembered.value || !await details.valid()) return
    s.refusal.value = null
    s.busy.value = true
    try {
      // A buyer back from a payment that did not go through is already past checkout.
      if (s.basket.value.state === 'basket' && await startCheckout(s.basket.value)) return
      await goPay(s.basket.value, s.remembered.value.token)
    }
    catch (e) {
      s.refusal.value = toRefusal(e)
      details.refused(s.refusal.value)
      // An extra that is no longer offered, or no longer valid, is taken off so the buyer can go on.
      if (s.refusal.value?.code?.startsWith('payments.checkout-extra.') || s.refusal.value?.code?.startsWith('fundraising.')) s.extras.value = []
    }
    finally {
      s.busy.value = false
    }
  }
  async function reserve() {
    if (!s.basket.value || !await details.valid()) return
    s.refusal.value = null
    s.busy.value = true
    try {
      done(await $api<CheckoutOutcome & { reference?: string }>(`/api/box-office/baskets/${encodeURIComponent(s.basket.value.orderId)}/reserve`, { method: 'POST', body: s.body.value, headers: s.headers.value }))
    }
    catch (e) {
      s.refusal.value = toRefusal(e)
      details.refused(s.refusal.value)
    }
    finally {
      s.busy.value = false
    }
  }
  return { sentTo, done, pay, reserve }
}

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

/** Asks, a few times over a few seconds, whether the payment has settled. A slow bank is told it will be emailed. */
function useSettle(s: CheckoutState, done: (result: CheckoutOutcome) => void) {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  return async function settle() {
    if (!s.basket.value || !s.remembered.value) return
    const { orderId } = s.basket.value
    const token = s.remembered.value.token
    s.checking.value = true
    s.refusal.value = null
    try {
      for (let i = 0; i < 8; i++) {
        const now: CheckoutBasket = await $api<CheckoutBasket>(`/api/box-office/baskets/${encodeURIComponent(orderId)}/check`, { method: 'POST', body: {}, headers: { 'x-basket-token': token } })
        s.basket.value = now
        if (now.state === 'confirmed') return done({ state: 'confirmed', reference: now.reference, totalMinor: s.payMinor.value })
        if (now.state !== 'awaiting_payment') return
        await sleep(1500)
      }
      done({ state: 'processing' })
    }
    catch (e) {
      s.refusal.value = toRefusal(e)
    }
    finally {
      s.checking.value = false
    }
  }
}

export function useCheckout(details: Details) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const route = useRoute()
  const s = useCheckoutState()
  const payment = useCheckoutPayment(s, details)
  const settle = useSettle(s, payment.done)
  const loading = ref(true)
  const returnUrl = ref('')
  onMounted(async () => {
    s.remembered.value = recallBasket()
    if (s.remembered.value) {
      try {
        s.basket.value = await $api<CheckoutBasket>(`/api/box-office/baskets/${encodeURIComponent(s.remembered.value.orderId)}`, { headers: { 'x-basket-token': s.remembered.value.token } })
        // Back from the provider's page with the payment made.
        if (s.basket.value.state === 'confirmed') payment.done({ state: 'confirmed', reference: s.basket.value.reference, totalMinor: s.payMinor.value })
        // Back from the bank's own page: ask whether the money arrived, unless the bank said no.
        else if (s.basket.value.state === 'awaiting_payment' && route.query.redirect_status) {
          if (route.query.redirect_status === 'failed') s.refusal.value = { code: 'box-office.basket.card-failed', reason: t('box-office.basket.card-failed') } as Refusal
          else void settle()
        }
        const performanceId = s.basket.value.lines[0]?.performanceId
        if (performanceId) s.page.value = await $api<CheckoutPage>(`/api/box-office/book/performances/${encodeURIComponent(performanceId)}`)
      }
      catch {
        s.basket.value = null
      }
    }
    returnUrl.value = `${window.location.origin}/book/basket`
    loading.value = false
  })
  return { ...s, ...payment, settle, loading, returnUrl }
}
