import type { LicenceState } from '../../shared/rights'

const TONE: Record<LicenceState, 'success' | 'warning' | 'danger' | 'info' | 'neutral'> = {
  'to-apply': 'warning', 'applied': 'info', 'granted': 'success', 'refused': 'danger', 'withdrawn': 'neutral', 'not-needed': 'success', 'held-by-company': 'success',
}

/** A licence's state as a StatusBadge tone: green once secured, amber while still to apply for. */
export const licenceTone = (state: LicenceState) => TONE[state]
