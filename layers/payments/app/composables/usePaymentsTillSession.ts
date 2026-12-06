// The seller's session at the till: one for every device they sell on, opened by the first sale at
// the place this device sold at last, and asked after by itself while news of it cannot arrive.
import type { Ref } from 'vue'
import { useDocumentVisibility, useIntervalFn } from '@vueuse/core'
import type { YourSession } from '../../shared/sessions'

export type TillRefusal = ReturnType<typeof toRefusal>
export interface TillFilled { basket: string, input: unknown }

export interface TillSessionOptions {
  session: Ref<YourSession | null | undefined>
  refreshSession: () => Promise<unknown>
  /** What the filled panels hold, sent with the opening so tonight's sale opens it at its space. */
  filled: () => TillFilled[]
  refusal: Ref<TillRefusal | null>
  /** News of the session, which may move on a sale being taken on a linked device. */
  onNews: () => void
}

const SESSION_REFRESH = 15_000 // not-policy: how often the till asks after the shared session without news
// The place this device last sold at, where its next session opens.
const SPACE_KEY = 'payments.till.space'

function deviceSpace(): string | null {
  try { return localStorage.getItem(SPACE_KEY) || null }
  catch { return null }
}

export function usePaymentsTillSession(o: TillSessionOptions) {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const open = computed(() => o.session.value?.session?.state === 'open')
  // Usable by someone with a session open or who may open one: the session waits for the first
  // sale, so coming to the till by mistake leaves nothing behind.
  const usable = computed(() => open.value || !!o.session.value?.mayOpen)
  // The seller's other devices change the session too: the server says so (useRealtime), and where
  // it cannot, the till asks again by itself.
  const visibility = useDocumentVisibility()
  const { connected: told } = useRealtime('payments.session', () => {
    void o.refreshSession()
    o.onNews()
  })
  useIntervalFn(() => { if (visibility.value === 'visible' && !told.value) void o.refreshSession() }, SESSION_REFRESH)
  watch(visibility, (now) => { if (now === 'visible') void o.refreshSession() })

  const nextPlace = ref<string | null>(null)
  // With no place of its own, the device shows where the session would open: the default space, or
  // the theatre's only space.
  onMounted(() => {
    if (open.value && o.session.value?.session) remember(o.session.value.session.spaceId)
    else nextPlace.value = deviceSpace() ?? o.session.value?.defaultSpaceId ?? null
  })
  function remember(spaceId: string | null) {
    try { localStorage.setItem(SPACE_KEY, spaceId ?? '') }
    catch { /* storage refused: the next session opens at the default */ }
    nextPlace.value = spaceId
  }
  // Moved on another of the seller's devices: this one follows, so a session reopened here opens there too.
  watch(() => (open.value ? o.session.value?.session?.spaceId : undefined), (spaceId) => {
    if (spaceId !== undefined && spaceId !== deviceSpace()) remember(spaceId)
  })
  /** Opens the seller's session if none is open, at this device's place. True once one is. */
  async function ensureSession(): Promise<boolean> {
    if (open.value) return true
    await $api('/api/payments/till/session', { method: 'POST', body: { spaceId: deviceSpace(), panels: o.filled() } })
    await o.refreshSession()
    return open.value
  }
  async function move(spaceId: string | null) {
    remember(spaceId)
    const current = o.session.value?.session
    if (!current || current.state !== 'open') return
    try {
      await $api(`/api/payments/sessions/${current.id}` as string, { method: 'PATCH', body: { spaceId } })
      await o.refreshSession()
    }
    catch (e) {
      o.refusal.value = toRefusal(e)
    }
  }
  return { session: o.session, open, usable, nextPlace, ensureSession, move }
}

export type TillPlace = ReturnType<typeof usePaymentsTillSession>
