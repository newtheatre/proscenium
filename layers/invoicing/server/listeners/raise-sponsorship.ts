// IE-26: a sponsorship agreed is drafted as an invoice from Fundraising's lines, for a person to check.
import { defineListener } from '#kit'
import { raiseFrom } from '../owners'

export default defineListener(async (event, unit) => {
  await raiseFrom(unit, 'fundraising', 'sponsorship', event.payload.sponsorshipId as string)
})
