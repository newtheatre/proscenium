// My rehearsals (screens M1 and M2; rules V1, A1): the person's calls grouped by day, their own time
// first, and their answer: Seen at once with Undo, or Can't make it with a note that tells the managers.
import { roomToConfirm, type MyCall, type Response } from '../../shared/mine'

export function useMyRehearsals() {
  const { t } = useT()
  const { dayNamed, time } = useDates()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const { offer } = useUndo()
  const toast = useToast()
  const query = useAPI<{ calls: MyCall[], feed?: boolean }>('/api/rehearsals/me/calls', { key: 'rehearsals:mine' })
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

  const calledAt = (c: MyCall) => c.fromAt ?? c.startsAt
  const now = Date.now()
  // Coming calls by day, then those that have ended, latest first.
  const coming = computed(() => (query.data.value?.calls ?? []).filter(c => c.endsAt > now && c.state !== 'done'))
  const past = computed(() => (query.data.value?.calls ?? []).filter(c => c.endsAt <= now || c.state === 'done').reverse())
  const days = computed(() => {
    const out = new Map<string, MyCall[]>()
    for (const c of coming.value) out.set(dayNamed(calledAt(c)), [...out.get(dayNamed(calledAt(c))) ?? [], c])
    return [...out].map(([day, calls]) => ({ day, calls }))
  })

  /** "19:30 to 22:00": the person's own time leads, not the call's start. */
  const when = (c: MyCall) => t('rehearsals.mine.when', { from: time(calledAt(c)), to: time(c.untilAt ?? c.endsAt) })
  const name = (c: MyCall) => t('rehearsals.mine.name', { call: c.title ?? c.kind, production: c.production })
  const place = (c: MyCall) => roomToConfirm(c.roomState) ? t('rehearsals.mine.room-to-confirm') : c.place
  const order = (c: MyCall) => c.order.map(u => [u.atLocal, u.label, u.name].filter(Boolean).join(' ')).join('; ')

  async function send(c: MyCall, response: Response, note: string | null = null): Promise<boolean> {
    refusal.value = null
    try {
      await $api(`/api/rehearsals/me/calls/${encodeURIComponent(c.id)}/response`, { method: 'POST', body: { response, note } })
      await query.refresh()
      return true
    }
    catch (e) {
      refusal.value = toRefusal(e)
      return false
    }
  }

  async function seen(c: MyCall) {
    const before = c.response
    if (await send(c, 'seen')) offer(t('rehearsals.mine.seen-done'), () => send(c, before))
  }

  async function cannot(c: MyCall, note: string | null): Promise<boolean> {
    const sent = await send(c, 'cannot', note)
    if (sent) toast.add({ title: t('rehearsals.mine.cannot-done'), color: 'success' })
    return sent
  }

  // Once the person has a calendar address, the page folds "Add to your calendar" to a link.
  const feed = computed(() => !!query.data.value?.feed)

  return { ...query, refusal, coming, past, days, feed, when, name, place, order, seen, cannot }
}
