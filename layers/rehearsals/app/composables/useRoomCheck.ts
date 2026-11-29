// RH-18 (P2): Spaces' answer for the chosen room as the manager types the time, so the first room
// picked is a free one. Nothing is booked until the call is saved.
import { watchDebounced } from '@vueuse/core'
import type { RoomCheck } from '../../shared/room-check'
import { callSpanOf, type CallForm } from '../utils/callForm'

export function useRoomCheck(o: { productionId: () => string, callId: () => string | null, form: CallForm }) {
  const dates = useDates()
  const { $api } = useNuxtApp()
  const check = ref<RoomCheck | null>(null)
  const checking = ref(false)
  const ask = computed(() => {
    const span = callSpanOf(o.form, dates.zone.value)
    if (o.form.where !== 'room' || !o.form.bookableId || !o.form.kindTermId || !span) return null
    const callId = o.callId()
    return { productionId: o.productionId(), kindTermId: o.form.kindTermId, bookableId: o.form.bookableId, ...span, ...(callId ? { callId } : {}) }
  })
  watchDebounced(ask, async (query) => {
    if (!query) {
      check.value = null
      return
    }
    checking.value = true
    try { check.value = await $api<RoomCheck>('/api/rehearsals/calls/room-check', { query }) }
    catch { check.value = null }
    finally { checking.value = false }
  }, { debounce: 400, immediate: true }) // not-policy: a pause in typing

  /** Moves the form to Spaces' nearest free time, keeping the length. */
  function takeNearest() {
    const near = check.value?.nearest
    if (!near) return
    const from = dates.toLocal(near.startsAt)
    Object.assign(o.form, { day: from.slice(0, 10), from: from.slice(11), until: dates.toLocal(near.endsAt).slice(11) }) // not-policy: date and time parts
  }
  return { check, checking, takeNearest }
}
