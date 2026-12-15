// I5, T-AV-34: withdraws a disconnected or erased calendar's consent at the provider. A throw is
// retried by the job; the connection and its blocks are already gone, so nothing waits on it.
import { defineJob } from '#kit'
import { revokeCalendarConsent, type CalendarProvider } from '#modules/core'

export default defineJob<{ provider: CalendarProvider, token: string }>(async (payload) => {
  await revokeCalendarConsent(payload.provider, payload.token)
})
