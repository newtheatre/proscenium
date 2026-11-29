// FR-13: a production's page shows the campaigns open now that are tied to it, with their progress.
import { hasOpenCampaigns } from '../../support'

export default {
  component: 'FundraisingProductionCampaigns',
  order: 75, // not-policy: after the other blocks on the page, before the sponsors
  appliesTo: hasOpenCampaigns,
}
