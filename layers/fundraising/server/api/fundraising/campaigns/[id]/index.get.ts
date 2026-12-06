// C6 Campaign: its details, settings and progress, whether the viewer may see its gifts, and whether
// checkout gifts go to it.
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute, useSetting } from '#kit'
import { requireCampaign } from '../../../../campaigns'
import { campaignRecord } from '../../../../campaign-access'
import { pictureOf } from '../../../../pictures'

export default defineRoute({ ability: 'fundraising.campaign.manage', record: campaignRecord, rateLimit: 'default' }, async (event, { actor }) => {
  const campaign = await requireCampaign(getRouterParam(event, 'id', { decode: true })!)
  return {
    campaign,
    image: await pictureOf(campaign.imageFileId),
    canViewGifts: (await can(actor, 'fundraising.donation.view')).allowed,
    checkout: {
      chosen: await useSetting('fundraising.checkout.campaign') === campaign.id,
      canChoose: (await can(actor, 'fundraising.settings.manage')).allowed,
    },
  }
})
