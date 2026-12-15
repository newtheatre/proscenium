// A sponsor approached: a new sponsorship, proposed until its terms are agreed (FR-30).
import { defineRoute } from '#kit'
import { createSponsorship, sponsorshipFields } from '../../../sponsorships'

export default defineRoute({ ability: 'fundraising.sponsorship.manage', rateLimit: 'write', idempotent: true, input: sponsorshipFields }, async (_event, { input, unit }) => (
  { sponsorshipId: await createSponsorship(unit.view(), input) }
))
