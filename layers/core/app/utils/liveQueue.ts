// How live mode's write queue moves (useLiveQueue; interface part 2, "Write queue"): pure, so the unit
// tier tests it. A refused batch waits aside for the person to dismiss, and the writes after it still go.
export interface QueueEntry<T> { item: T, at: number }
export interface RefusedBatch<T> { items: T[], reason: string }
export interface QueueState<T> { items: QueueEntry<T>[], sending: QueueEntry<T>[] | null, refused: RefusedBatch<T>[] }

/** The stored shape's version; storage from before it kept bare items with no time. */
export const QUEUE_VERSION = 2

export const emptyQueue = <T>(): QueueState<T> => ({ items: [], sending: null, refused: [] })

const entries = <T>(list: unknown, now: number, wrapped: boolean): QueueEntry<T>[] =>
  Array.isArray(list) ? list.map(e => (wrapped ? e as QueueEntry<T> : { item: e as T, at: now })) : []

/** What browser storage held, in the current shape; an older queue's writes count as made now. */
export function fromStored<T>(raw: unknown, now: number): QueueState<T> {
  const kept = raw as { v?: number, items?: unknown, sending?: unknown, refused?: unknown } | null
  if (!kept || typeof kept !== 'object' || !Array.isArray(kept.items)) return emptyQueue()
  const wrapped = kept.v === QUEUE_VERSION
  const sending = entries<T>(kept.sending, now, wrapped)
  return {
    items: entries<T>(kept.items, now, wrapped),
    sending: sending.length ? sending : null,
    refused: wrapped && Array.isArray(kept.refused) ? kept.refused as RefusedBatch<T>[] : [],
  }
}

/** A refusal the server will give again however often it is asked: a 4xx other than 408 and 429. */
export function isFinal(status: number): boolean {
  return status >= 400 && status < 500 && status !== 408 && status !== 429 // not-policy: HTTP status classes
}

/**
 * The batch to send: one already on its way goes again as it was, else everything waiting. A write
 * older than `keepForMs` is never sent, since the server no longer remembers its key; it is refused.
 */
export function nextBatch<T>(state: QueueState<T>, now: number, keepForMs: number, tooOld: string): QueueState<T> {
  const fromSending = !!state.sending?.length
  const batch = fromSending ? state.sending! : state.items
  const stale = batch.filter(e => e.at <= now - keepForMs)
  const fresh = batch.filter(e => e.at > now - keepForMs)
  return {
    items: fromSending ? state.items : [],
    sending: fresh.length ? fresh : null,
    refused: stale.length ? [...state.refused, { items: stale.map(e => e.item), reason: tooOld }] : state.refused,
  }
}

/** The server has the batch on its way. */
export const confirmBatch = <T>(state: QueueState<T>): QueueState<T> => ({ ...state, sending: null })

/** The server refused the batch for good: it waits aside, with the reason, until dismissed. */
export function refuseBatch<T>(state: QueueState<T>, reason: string): QueueState<T> {
  if (!state.sending?.length) return state
  return { ...state, sending: null, refused: [...state.refused, { items: state.sending.map(e => e.item), reason }] }
}

/** The person has checked what was refused and lets it go. */
export const dismissRefused = <T>(state: QueueState<T>): QueueState<T> => ({ ...state, refused: [] })
