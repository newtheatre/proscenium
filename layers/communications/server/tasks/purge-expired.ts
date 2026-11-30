// Daily: sign-ups never confirmed within the window are forgotten, each leaving an expired record
// (part 3), and consent records and recipient rows past their retention are deleted (part 4).
import { defineTask } from '#kit'
import { purgeExpired } from '../links'
import { sweepConsentRecords, sweepRecipients } from '../retention'

export default defineTask(async (unit) => {
  await purgeExpired(unit)
  await sweepConsentRecords(unit)
  await sweepRecipients(unit)
})
