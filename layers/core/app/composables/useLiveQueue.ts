// Live mode's queue of waiting writes (docs/kit/interface.md, "Live mode"): what a live screen does
// while the device is offline is kept on the device and sent, oldest first, when the connection
// returns. A screen gives the queue a name and a `send` that takes the waiting items and resolves
// once the server has them; until it resolves they stay, so a write is never lost to a dropped
// connection. A batch whose answer was lost is sent again unchanged, so `send` must be safe to
// repeat (give each item an id the server can recognise). A batch the server refuses for good waits
// aside with its reason until the person dismisses it (useLiveRefused); a failure to reach the site
// is retried on a timer. The status strip shows how many writes are waiting on every queue.
//
// The device copy is browser storage: it survives a reload, but not clearing the site's data or a
// private window, where the queue works for the life of the page.
import { useOnline } from '@vueuse/core'
import { isPracticePath, practiceKey } from '../../shared/practice'
import { confirmBatch, dismissRefused, emptyQueue, fromStored, isFinal, nextBatch, QUEUE_VERSION, refuseBatch, type QueueState } from '../utils/liveQueue'

const PREFIX = 'proscenium:live-queue:' // not-policy: a storage key
const RETRY_MS = 30_000 // not-policy: how soon a write that could not reach the site is tried again
const KEEP_FOR = 'core.idempotency.keep-for'
const FALLBACK_KEEP_FOR = 172_800 // not-policy: the setting's own default, for a page that could not read it

// Each queue's dismiss, so the status strip can offer it; browser only.
const dismissers = new Map<string, () => void>()

function read<T>(key: string): QueueState<T> {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    if (raw) return fromStored<T>(JSON.parse(raw), Date.now())
  }
  catch {
    // Storage blocked or unreadable: the queue lives in memory only.
  }
  return emptyQueue()
}

function write<T>(key: string, kept: QueueState<T>) {
  try {
    if (kept.items.length || kept.sending?.length || kept.refused.length) localStorage.setItem(PREFIX + key, JSON.stringify({ v: QUEUE_VERSION, ...kept }))
    else localStorage.removeItem(PREFIX + key)
  }
  catch {
    // As above: kept in memory for the life of the page.
  }
}

function keepForMs(settings: Record<string, { value: unknown }> | null | undefined): number {
  const seconds = settings?.[KEEP_FOR]?.value
  return (typeof seconds === 'number' ? seconds : FALLBACK_KEEP_FOR) * 1000 // not-policy: seconds to milliseconds
}

/** Puts one queue's waiting count and refused writes where the status strip reads them. */
function showOnStrip<T>(key: string, count: Ref<number>, refused: Ref<{ items: T[], reason: string }[]>, dismiss: () => void) {
  const waiting = useState<Record<string, number>>('core:live-queue', () => ({}))
  const refusedCounts = useState<Record<string, { count: number, reasons: string[] }>>('core:live-queue-refused', () => ({}))
  watch(count, (n) => {
    waiting.value = { ...waiting.value, [key]: n }
  }, { immediate: true })
  watch(refused, (list) => {
    const { [key]: _, ...rest } = refusedCounts.value
    refusedCounts.value = list.length ? { ...rest, [key]: { count: list.reduce((n, b) => n + b.items.length, 0), reasons: [...new Set(list.map(b => b.reason))] } } : rest
  }, { immediate: true })
  if (import.meta.client) dismissers.set(key, dismiss)
  onScopeDispose(() => {
    const { [key]: _, ...rest } = waiting.value
    waiting.value = rest
    const { [key]: __, ...others } = refusedCounts.value
    refusedCounts.value = others
    dismissers.delete(key)
  })
}

export function useLiveQueue<T, R = unknown>(name: string, send: (items: T[]) => Promise<R>, options: { onSent?: (items: T[], answer: R) => void } = {}) {
  const { t } = useT()
  const online = useOnline()
  const { data: settings } = usePublicSettings()
  // A practice tab's writes wait apart and are sent only from a practice page, so with the mark (O5).
  const key = practiceKey(name, isPracticePath(useRoute().path))
  const kept = ref(import.meta.client ? read<T>(key) : emptyQueue<T>()) as Ref<QueueState<T>>
  const sending = ref(false)
  const failed = ref(false)
  let retry: ReturnType<typeof setTimeout> | undefined

  const count = computed(() => kept.value.items.length + (kept.value.sending?.length ?? 0))
  const refused = computed(() => kept.value.refused)
  showOnStrip(key, count, refused, dismiss)
  onScopeDispose(() => clearTimeout(retry))

  function save() {
    write(key, kept.value)
  }

  /** Keeps an item to send; sends at once when online. */
  function add(item: T) {
    kept.value = { ...kept.value, items: [...kept.value.items, { item, at: Date.now() }] }
    save()
    void flush()
  }

  /** Lets go of what the server refused, once the person has seen it. */
  function dismiss() {
    kept.value = dismissRefused(kept.value)
    save()
  }

  /** Sends what is waiting, if the device is online and nothing is on its way already. */
  async function flush() {
    if (!import.meta.client || sending.value || !online.value) return
    clearTimeout(retry)
    kept.value = nextBatch(kept.value, Date.now(), keepForMs(settings.value), t('core.live.too-old'))
    save()
    const batch = kept.value.sending?.map(e => e.item)
    if (!batch) return
    sending.value = true
    try {
      const answer = await send(batch)
      kept.value = confirmBatch(kept.value)
      failed.value = false
      options.onSent?.(batch, answer)
    }
    catch (error) {
      const refusal = toRefusal(error)
      failed.value = !isFinal(refusal.status)
      if (failed.value) retry = setTimeout(() => void flush(), RETRY_MS)
      else kept.value = refuseBatch(kept.value, refusal.reason)
    }
    finally {
      sending.value = false
      save()
    }
    if (!failed.value && kept.value.items.length) await flush()
  }

  watch(online, (now) => {
    if (now) void flush()
  })
  onMounted(() => {
    kept.value = read<T>(key)
    void flush()
  })

  /** Every item not yet confirmed by the server, waiting or on its way; a refused one is not. */
  const pending = computed(() => [...(kept.value.sending ?? []), ...kept.value.items].map(e => e.item))
  return { add, flush, dismiss, pending, refused, count, sending, failed }
}

/** How many writes are waiting on every live queue on this page, for the status strip. */
export function useLiveWaiting() {
  const waiting = useState<Record<string, number>>('core:live-queue', () => ({}))
  return computed(() => Object.values(waiting.value).reduce((n, v) => n + v, 0))
}

/** Writes the server refused on this page's live queues, each with its reasons and a dismiss. */
export function useLiveRefused() {
  const refused = useState<Record<string, { count: number, reasons: string[] }>>('core:live-queue-refused', () => ({}))
  return computed(() => Object.entries(refused.value).map(([key, { count, reasons }]) => ({ key, count, reasons, dismiss: () => dismissers.get(key)?.() })))
}
