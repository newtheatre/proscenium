// What the team screens draw: one read per screen, with what the viewer may do.
import { can, useSetting } from '#kit'
import type { Actor } from '#kit'
import { getProduction } from '#modules/core'
import type { TeamPage } from '../shared/productions'
import { listPositions } from './positions'
import { teamOf } from './team'

export async function teamPage(actor: Actor, productionId: string): Promise<TeamPage> {
  const production = await getProduction(productionId)
  const [team, positions, canManage, offerCredits] = await Promise.all([
    teamOf(productionId, { includeLeft: true }),
    listPositions(),
    can(actor, 'productions.team.manage', ['core.production', productionId]).then(d => !!d.allowed),
    useSetting('productions.team.offer-credits') as Promise<boolean>,
  ])
  const current = team.filter(m => m.leftOn === null)
  return {
    production: { id: production.id, title: production.title, slug: production.slug },
    current,
    left: team.filter(m => m.leftOn !== null),
    positions: canManage ? positions.filter(p => !p.archived) : [],
    canManage,
    offerCredits,
    noLead: !current.some(m => m.lead),
  }
}
