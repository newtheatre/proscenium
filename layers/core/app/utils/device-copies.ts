// What this device keeps for the signed-in person (Interface, part 2, "On the device"): list columns,
// live screens' copies, their waiting writes and form drafts. All of it goes on sign-out.
const SIGNED_IN = ['core:list-columns:', 'proscenium:live-data:', 'proscenium:live-queue:', 'proscenium:draft:'] // not-policy: storage keys
const QUEUE = 'proscenium:live-queue:' // not-policy: a storage key

type Kept = Pick<Storage, 'length' | 'key' | 'getItem' | 'removeItem'>

function keys(storage: Kept): string[] {
  const out: string[] = []
  for (let i = 0; i < storage.length; i++) {
    const name = storage.key(i)
    if (name) out.push(name)
  }
  return out
}

/** How many writes made on this device are still waiting to be sent, across every live queue. */
export function unsentWrites(storage: Kept): number {
  let n = 0
  for (const name of keys(storage).filter(k => k.startsWith(QUEUE))) {
    try {
      const kept = JSON.parse(storage.getItem(name) ?? 'null') as { items?: unknown[], sending?: unknown[] | null } | null
      n += (Array.isArray(kept?.items) ? kept.items.length : 0) + (Array.isArray(kept?.sending) ? kept.sending.length : 0)
    }
    catch {
      // An unreadable entry holds nothing that can be sent.
    }
  }
  return n
}

/** Removes everything this device kept for the person signing out. */
export function forgetSignedInCopies(storage: Kept): void {
  for (const name of keys(storage)) if (SIGNED_IN.some(prefix => name.startsWith(prefix))) storage.removeItem(name)
}
