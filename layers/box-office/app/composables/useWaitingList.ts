// The visitor's side of the waiting list (BO-60, BO-61): joining for a sold-out performance, an
// offer opened from its email and taken as a basket, and a place left from the joining email.

export interface WaitingOffer { state: 'offered' | 'accepted' | 'lapsed' | 'left' | 'closed', performanceId: string, slug: string, show: string, startsAt: number, bandId: string, seats: number, expiresAt: number }
export interface WaitingPlace { state: 'waiting' | 'offered' | 'accepted' | 'lapsed' | 'left' | 'closed', show: string, startsAt: number, seats: number }

export function useWaitingListJoin(performanceId: () => string) {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const state = reactive({ partySize: 2, email: '', bandId: 'any' })
  const joined = ref(false)
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

  async function join(challenge: () => Promise<string>) {
    refusal.value = null
    try {
      const token = await challenge()
      await $api(`/api/box-office/book/performances/${encodeURIComponent(performanceId())}/waiting-list`, {
        method: 'POST',
        body: { partySize: state.partySize, email: state.email, ...(state.bandId !== 'any' ? { bandId: state.bandId } : {}) },
        headers: { 'idempotency-key': crypto.randomUUID(), ...(token ? { 'cf-turnstile-response': token } : {}) },
      })
      joined.value = true
    }
    catch (e) {
      refusal.value = toRefusal(e)
    }
  }
  return { state, joined, refusal, join }
}

/** An offer by the token in its link, which goes in the body so it lands in no log. */
export function useWaitingOffer(token: () => string) {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const offer = ref<WaitingOffer | null>(null)
  const missing = ref(false)
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

  async function load() {
    offer.value = await $api<WaitingOffer>('/api/box-office/waiting-list/offer', { method: 'POST', body: { token: token() } }).catch(() => null)
    missing.value = !offer.value
  }

  async function take(lines: { ticketTypeId: string, quantity: number }[]) {
    refusal.value = null
    try {
      const basket = await $api<{ orderId: string, token: string }>('/api/box-office/waiting-list/offer/accept', { method: 'POST', body: { token: token(), lines }, headers: { 'idempotency-key': crypto.randomUUID() } })
      rememberBasket({ orderId: basket.orderId, token: basket.token, back: `/book/offer/${token()}` })
      await navigateTo('/book/basket')
    }
    catch (e) {
      refusal.value = toRefusal(e)
      await load()
    }
  }
  return { offer, missing, refusal, load, take }
}

export function useWaitingPlace(token: () => string) {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const place = ref<WaitingPlace | null>(null)
  const missing = ref(false)
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

  async function load() {
    place.value = await $api<WaitingPlace>('/api/box-office/waiting-list/place', { method: 'POST', body: { token: token() } }).catch(() => null)
    missing.value = !place.value
  }

  async function leave() {
    refusal.value = null
    try {
      await $api('/api/box-office/waiting-list/leave', { method: 'POST', body: { token: token() }, headers: { 'idempotency-key': crypto.randomUUID() } })
      await load()
    }
    catch (e) {
      refusal.value = toRefusal(e)
    }
  }
  return { place, missing, refusal, load, leave }
}
