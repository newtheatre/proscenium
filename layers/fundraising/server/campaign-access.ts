// Part 7: a grant of campaign.manage on a production covers the campaigns tied to that production only.
import { getRouterParam, type RequestEvent } from 'nuxt/server'
import { can, requireAbility, type Actor } from '#kit'
import { listCampaigns, type CampaignLine } from './campaigns'

const MANAGE = 'fundraising.campaign.manage'

export const campaignRecord = (event: RequestEvent) => ['fundraising.campaign', getRouterParam(event, 'id', { decode: true })] as const

/** Refuses unless the actor may manage campaigns for this production, or site-wide for one tied to none. */
export async function requireForProduction(actor: Actor, productionId: string | null): Promise<void> {
  await requireAbility(actor, MANAGE, productionId ? ['core.production', productionId] : undefined)
}

/** Every campaign for a site-wide manager; otherwise only those under the productions they manage for. */
export async function campaignsManagedBy(actor: Actor): Promise<CampaignLine[]> {
  const campaigns = await listCampaigns()
  if ((await can(actor, MANAGE)).allowed) return campaigns
  await requireAbility(actor, MANAGE, undefined, { anyRecord: true })
  const mine: CampaignLine[] = []
  for (const c of campaigns) if ((await can(actor, MANAGE, ['fundraising.campaign', c.id])).allowed) mine.push(c)
  return mine
}
