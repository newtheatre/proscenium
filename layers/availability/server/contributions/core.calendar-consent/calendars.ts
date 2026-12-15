// AV-31: Availability's Google and Microsoft calendar connections, through Identity's consent (ID-48).
import type { CalendarConsent } from '#modules/core'
import { offers, received } from '../../consent'

export default { offers, received } satisfies CalendarConsent
