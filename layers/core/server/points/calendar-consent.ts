// Contract for core.calendar-consent (ID-48): a module asking a person for read access to their own
// Google or Microsoft calendar. The consent is a connection, never a sign-in (0008).
import type { UnitView } from '#kit'

export type CalendarProvider = 'google' | 'microsoft'

/** What the person gave: the provider account's stable key and the refresh token, sealed with sealSpecial. */
export interface CalendarConsentGiven {
  accountId: string
  provider: CalendarProvider
  /** Google's `sub`, Microsoft's `<tid>:<oid>`: the same calendar account gives the same subject again. */
  subject: string
  token: string
}

export interface CalendarConsent {
  /** Whether the module offers this provider now, as its own switches stand; checked before the redirect. */
  offers: (provider: CalendarProvider) => Promise<boolean>
  /** Keeps the consent in the callback's unit and names the site path to go to. Refuse before the first write. */
  received: (unit: UnitView, consent: CalendarConsentGiven) => Promise<string>
}
