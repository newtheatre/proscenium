// The show report on the night (S20, PD-30): taps and notes wait on the device while there is no signal
// and go, oldest first, when it returns. Each carries its own id as the idempotency key, so a batch sent
// twice writes once; one the server refuses is said once and dropped rather than blocking the rest.
import type { ShowReportView, TimingRow } from '../../shared/show-reports'

export type LiveWrite
  = | { id: string, type: 'timing', kind: TimingRow['kind'], act?: number, at: number }
    | { id: string, type: 'note', departmentTermId: string | null, body: string, action: boolean, at: number }

export async function useLiveShowReport(performanceId: MaybeRefOrGetter<string>) {
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const base = computed(() => `/api/productions/performances/${encodeURIComponent(toValue(performanceId))}/show-report`)

  async function sendOne(item: LiveWrite) {
    const { id, type, at, ...rest } = item
    const body = type === 'timing' ? { ...rest, at } : rest
    try {
      await $api(`${base.value}/${type === 'timing' ? 'timings' : 'notes'}`, { method: 'POST', headers: { 'idempotency-key': id }, body })
    }
    catch (e) {
      const r = toRefusal(e)
      if (!r.status || r.status >= 500) throw e // not-policy: a server error or no signal waits to go again
      toast.add({ title: r.reason, description: r.remedy, color: 'error' })
    }
  }
  // The queue reads the route and state, so it is made before the first await loses Nuxt's context.
  let reload = async () => {}
  const queue = useLiveQueue<LiveWrite>(`productions.show-report:${toValue(performanceId)}`, async (items) => {
    for (const item of items) await sendOne(item)
  }, { onSent: () => void reload() })
  const { data, status, error, refresh } = await useAPI<ShowReportView>(base, { key: computed(() => `productions:live-report:${toValue(performanceId)}`) })
  reload = refresh

  const pendingTimings = computed(() => queue.pending.value.filter((p): p is Extract<LiveWrite, { type: 'timing' }> => p.type === 'timing'))
  /** Server times and those still waiting, in order, so the next tap reads both. */
  const timings = computed(() => [
    ...(data.value?.timings ?? []).map(x => ({ ...x, waiting: false })),
    ...pendingTimings.value.map(p => ({ id: p.id, kind: p.kind, act: p.act ?? null, at: p.at, source: 'typed' as const, waiting: true })),
  ].sort((a, b) => a.at - b.at))
  const notes = computed(() => queue.pending.value.filter((p): p is Extract<LiveWrite, { type: 'note' }> => p.type === 'note'))

  return {
    data, status, error, refresh, queue, timings, notes,
    tap: (kind: TimingRow['kind'], act?: number) => queue.add({ id: crypto.randomUUID(), type: 'timing', kind, ...(act ? { act } : {}), at: Date.now() }),
    note: (n: { departmentTermId: string | null, body: string, action: boolean }) => queue.add({ id: crypto.randomUUID(), type: 'note', ...n, at: Date.now() }),
  }
}
