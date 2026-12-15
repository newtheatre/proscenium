// What Check and pay says about the access scheme (BO-19): needs are never copied onto the booking;
// front of house reads them on the night through the person's own on-the-night switch (Matt, 1 December 2026).

/** Box office's purpose for sharing needs with front of house on the night. */
export const ON_THE_NIGHT = 'box-office.on-the-night'

export type AccessAtCheckout = 'shared' | 'not-shared' | 'waiting' | 'apply'

export interface AccessFacts {
  enabled: boolean
  status?: 'submitted' | 'more-info' | 'accepted' | 'rejected' | null
  sharing?: { id: string, on: boolean }[]
}

/** Which line to show, or null for none while the scheme is off. */
export function accessAtCheckout(facts: AccessFacts): AccessAtCheckout | null {
  if (!facts.enabled) return null
  if (facts.status === 'accepted') return facts.sharing?.some(s => s.id === ON_THE_NIGHT && s.on) ? 'shared' : 'not-shared'
  if (facts.status === 'submitted' || facts.status === 'more-info') return 'waiting'
  return 'apply'
}
