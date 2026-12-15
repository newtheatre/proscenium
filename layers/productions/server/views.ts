// What the team screens draw: one read per screen, with what the viewer may do.
import { can, useSetting } from '#kit'
import type { Actor } from '#kit'
import { canonicalAccount, getProduction, listCredits } from '#modules/core'
import type { CreditedRow, PositionRow, TeamPage, TeamRow } from '../shared/productions'
import { listPositions } from './positions'
import { teamOf } from './team'
import { teamGaps } from './training'
import { underEighteen } from './under-18'

const words = (s: string) => s.trim().toLowerCase()

/** PD-07: accounts credited on the production with no current team row; nothing is added without a press. */
async function creditedNotOnTeam(productionId: string, current: TeamRow[], positions: PositionRow[]): Promise<CreditedRow[]> {
  const onTeam = new Set(current.map(m => m.accountId))
  const held = new Set(current.map(m => m.creditId).filter(Boolean))
  const out: CreditedRow[] = []
  for (const c of await listCredits(productionId)) {
    if (!c.accountId || held.has(c.id)) continue
    const accountId = await canonicalAccount(c.accountId)
    if (onTeam.has(accountId) || out.some(o => o.accountId === accountId)) continue
    const match = positions.find(p => !p.perCharacter && (words(p.creditRole ?? p.name) === words(c.role) || words(p.name) === words(c.role)))
    out.push({ creditId: c.id, accountId, name: c.accountLabel ?? c.creditedName, role: c.role, positionId: match?.id ?? null })
  }
  return out
}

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
    credited: canManage ? await creditedNotOnTeam(productionId, current, positions.filter(p => !p.archived)) : [],
    training: canManage ? await teamGaps(productionId, current, positions) : {},
    production: { id: production.id, title: production.title, slug: production.slug },
    current,
    left: team.filter(m => m.leftOn !== null),
    positions: canManage ? positions.filter(p => !p.archived) : [],
    canManage,
    offerCredits,
    noLead: !current.some(m => m.lead),
    underEighteen: canManage ? await underEighteen(current) : [],
  }
}
