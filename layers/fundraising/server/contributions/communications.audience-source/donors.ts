// Everyone who gave, for an appeal (FR-35). Communications applies consent; Fundraising never sends.
import { donorCount, donorPage, type AudienceSource } from '../../donor-audience'

export default {
  key: 'fundraising.donors',
  side: 'audience',
  parameters: [
    { key: 'fund', kind: 'record', type: 'fundraising.fund' },
    { key: 'campaign', kind: 'record', type: 'fundraising.campaign' },
    { key: 'months', kind: 'number', min: 1 },
  ],
  notices: false,
  ability: 'fundraising.donation.view',
  count: donorCount,
  page: (params, cursor) => donorPage(params, cursor),
} satisfies AudienceSource
