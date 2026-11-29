// The fixture's calendar connections (ID-48): it keeps what it is given in memory, offers what the
// test says, and sends the browser back to a page naming the provider.
import type { CalendarConsent, CalendarConsentGiven, CalendarProvider } from '#modules/core'

export const received: CalendarConsentGiven[] = []
export const offered = new Set<CalendarProvider>(['google', 'microsoft'])

export default {
  async offers(provider) {
    return offered.has(provider)
  },
  async received(unit, consent) {
    received.push(consent)
    unit.audit({ action: 'create', record: ['core.account', consent.accountId], detail: { provider: consent.provider } })
    return `/members/calendars?connected=${consent.provider}`
  },
} satisfies CalendarConsent
