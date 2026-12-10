// One value a screen keeps on this device under a key, such as the place a till sells at or a sale a
// reload should bring back. A browser may refuse storage (a private window, a full store), and what
// it holds may be unreadable: neither is ever a thrown error, the value is simply not kept.
export interface DeviceKept<T> {
  /** What is kept, or null for nothing. */
  read: () => T | null
  /** As `read`, but undefined where storage cannot say, for a caller that must not take that as nothing. */
  look: () => T | null | undefined
  /** Keeps the value, or forgets it with null. */
  keep: (value: T | null) => void
}
export interface DeviceKeptOptions {
  /** Kept for this tab only, so it goes when the tab is closed. */
  tab?: boolean
  /** The value is text, kept as it is. */
  text?: boolean
}

export function deviceKept(key: string, o: DeviceKeptOptions & { text: true }): DeviceKept<string>
export function deviceKept<T>(key: string, o?: DeviceKeptOptions & { text?: false }): DeviceKept<T>
export function deviceKept<T>(key: string, o: DeviceKeptOptions = {}): DeviceKept<T> {
  const storage = () => (o.tab ? sessionStorage : localStorage)
  function look(): T | null | undefined {
    try {
      const raw = storage().getItem(key)
      if (o.text) return (raw || null) as T | null
      return JSON.parse(raw ?? 'null') as T | null
    }
    catch { return undefined }
  }
  function keep(value: T | null) {
    try {
      if (value === null) storage().removeItem(key)
      else storage().setItem(key, o.text ? String(value) : JSON.stringify(value))
    }
    catch { /* refused: it lasts until the page is closed */ }
  }
  return { read: () => look() ?? null, look, keep }
}
