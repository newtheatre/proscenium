// C2's choices: every fund and campaign a gift may be filtered by, and what the viewer may do from the list.
import { all, can, defineRoute } from '#kit'

export default defineRoute({ ability: 'fundraising.donation.view', rateLimit: 'default' }, async (_event, { actor }) => ({
  funds: await all<{ value: string, label: string }>('SELECT id AS value, name AS label FROM fundraising_funds ORDER BY name'),
  campaigns: await all<{ value: string, label: string }>('SELECT id AS value, title AS label FROM fundraising_campaigns ORDER BY opens_at DESC'),
  canRecord: (await can(actor, 'fundraising.donation.record')).allowed,
  canExport: (await can(actor, 'fundraising.donation.export')).allowed,
}))
