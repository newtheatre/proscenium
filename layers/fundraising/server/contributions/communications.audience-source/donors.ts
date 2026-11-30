// Everyone who gave, for an appeal (FR-35). Communications applies consent; Fundraising never sends.
import { donorCount, donorIncludes, donorPage, type AudienceSource } from '../../donor-audience'

export default {
  label: 'fundraising.audience.donors',
  side: 'audience',
  parameters: {
    fund: { kind: 'record', type: 'fundraising.fund', optional: true },
    campaign: { kind: 'record', type: 'fundraising.campaign', optional: true },
    months: { kind: 'number', min: 1, max: 120, optional: true }, // not-policy: the composer's range, ten years back at most
  },
  notices: false,
  ability: 'fundraising.donation.view',
  count: donorCount,
  page: (params, cursor) => donorPage(params, cursor),
  includes: donorIncludes,
} satisfies AudienceSource
