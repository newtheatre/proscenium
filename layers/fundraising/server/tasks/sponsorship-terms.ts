// Daily: sponsorships start, end and lapse on their dates, and renewal reminders go out (part 3, S2).
import { defineTask } from '#kit'
import { moveSponsorshipTerms } from '../sponsorship-terms'

export default defineTask(async (unit) => {
  await moveSponsorshipTerms(unit)
})
