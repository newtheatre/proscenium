// PD-08: the team's contact sheet. Each person's own switch, per production, off by default; the sheet
// reads email and phone from Identity as it is drawn, and only for those who share.
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { refuse, useDb, useSetting } from '#kit'
import type { Actor, UnitView } from '#kit'
import { inAccountScope } from '#kit/accounts'
import { addressesFor, phonesFor } from '#modules/core'
import type { ContactSheet } from '../shared/productions'
import { teamOf } from './team'
import { seesAges, underEighteen } from './under-18'

export const sharingInput = z.object({ share: z.boolean() }).strict()

const mine = (productionId: string, accountId: string) => sql`production_id = ${productionId} AND left_on IS NULL AND ${inAccountScope('account_id', accountId)}`

export async function setSharing(unit: UnitView, actor: Actor, productionId: string, input: z.infer<typeof sharingInput>): Promise<void> {
  if (!actor.accountId || !await useDb().get(sql`SELECT 1 FROM productions_team_members WHERE ${mine(productionId, actor.accountId)}`))
    refuse('productions.team.not-on-team', 'Only people on the team share their contact details here.', { status: 403 })
  unit.add(sql`UPDATE productions_team_members SET share_contact = ${input.share ? 1 : 0} WHERE ${mine(productionId, actor.accountId!)}`)
  unit.audit({ action: 'update', record: ['core.production', productionId], detail: { shareContact: input.share } })
}

export async function contactSheet(actor: Actor, productionId: string): Promise<ContactSheet> {
  const enabled = await useSetting('productions.team.contact-sheet') === true
  const team = await teamOf(productionId)
  const me = actor.accountId ? team.find(m => m.accountId === actor.accountId) : undefined
  const sharing = actor.accountId ? !!await useDb().get(sql`SELECT 1 FROM productions_team_members WHERE ${mine(productionId, actor.accountId)} AND share_contact = 1`) : false
  if (!enabled) return { enabled, onTeam: !!me, sharing, contacts: [], underEighteen: [] }
  const shared = await useDb().all<{ accountId: string }>(sql`SELECT DISTINCT account_id AS accountId FROM productions_team_members WHERE production_id = ${productionId} AND left_on IS NULL AND share_contact = 1`)
  const ids = new Set(team.filter(m => shared.some(s => s.accountId === m.accountId)).map(m => m.accountId))
  const [emails, phones] = await Promise.all([addressesFor([...ids], 'members'), phonesFor([...ids])])
  const contacts = [...ids].map((id) => {
    const rows = team.filter(m => m.accountId === id)
    return { accountId: id, name: rows[0]!.name, positions: rows.map(m => m.characterName ?? m.positionName), email: emails.get(id) ?? null, phone: phones.get(id) ?? null }
  })
  const young = await seesAges(actor, productionId) ? await underEighteen(team) : []
  return { enabled, onTeam: !!me, sharing, contacts, underEighteen: young.filter(id => ids.has(id)) }
}
