// The team (part 3, PD-02): one row per person per position, kept after they leave. Every current member
// has a core credit, written in the same unit through core's services, so core's own team fact covers
// the whole team; "Credit as" unticked writes it hidden rather than leaving it out.
import { sql } from 'drizzle-orm'
import { z } from 'zod'
import { all, first, newId, nowMs, refuse, today, useDb, useSetting } from '#kit'
import type { Actor, UnitView } from '#kit'
import { inAccountScope } from '#kit/accounts'
import { accountLabel, addCredit, canonicalAccount, listTerms, removeCredit, updateCredit } from '#modules/core'
import { LIMITS } from '../shared/productions'
import type { PositionRow, TeamRow } from '../shared/productions'
import { requirePosition } from './positions'
import { closeByRule, reopenByRule } from './rules'
import { tellAdded } from './team-follow'

const character = z.string().trim().min(1).max(LIMITS.character)

export const addInput = z.object({
  accountId: z.string().min(1),
  positionId: z.string().min(1),
  characterName: character.optional(),
  joinedOn: z.iso.date().optional(),
  credit: z.boolean().optional(),
  // PD-07: someone already credited joins on that credit rather than a second one.
  creditId: z.string().optional(),
})
export const changeInput = z.object({
  positionId: z.string().min(1).optional(),
  characterName: character.nullable().optional(),
  updateCredit: z.boolean().default(true),
})
export const leaveInput = z.object({
  leftOn: z.iso.date().optional(),
  removeCredit: z.boolean().default(false),
})

export interface Member { id: string, productionId: string, accountId: string, positionId: string, characterName: string | null, joinedOn: string, leftOn: string | null, creditId: string | null }

const MEMBER = `SELECT id, production_id AS productionId, account_id AS accountId, position_id AS positionId, character_name AS characterName,
  joined_on AS joinedOn, left_on AS leftOn, credit_id AS creditId FROM productions_team_members`

export async function requireMember(productionId: string, id: string): Promise<Member> {
  const row = await first<Member>(`${MEMBER} WHERE id = ? AND production_id = ?`, id, productionId)
  if (!row) refuse('core.not-found', 'There is no such team member.', { status: 404 })
  return row!
}

const CHANGED = { code: 'productions.team.changed-elsewhere', reason: 'Someone changed this team member just now.', remedy: 'Reload the page.' }

async function usablePosition(positionId: string, characterName: string | null | undefined): Promise<PositionRow> {
  const position = await requirePosition(positionId)
  if (position.archived) refuse('productions.position.archived', `${position.name} is archived.`, { status: 422, remedy: 'Restore it, or choose another position.', fields: { positionId: 'Archived.' } })
  if (position.perCharacter && !characterName)
    refuse('productions.team.character-needed', `${position.name} is credited by character.`, { status: 422, fields: { characterName: 'Say which character.' } })
  return position
}

async function refuseIfOnTeam(productionId: string, accountId: string, position: PositionRow, except?: string): Promise<void> {
  const rows = await useDb().all<{ id: string }>(sql`SELECT m.id FROM productions_team_members m
    WHERE m.production_id = ${productionId} AND m.position_id = ${position.id} AND m.left_on IS NULL AND ${inAccountScope('m.account_id', accountId)}`)
  if (rows.some(r => r.id !== except))
    refuse('productions.already-on-team', `This person is already ${position.name} on this production.`, { status: 409, fields: { positionId: 'Already held.' } })
}

/** What core's credit says: the character for a cast position, otherwise the position's role words. */
async function creditWords(position: PositionRow, characterName: string | null): Promise<{ role: string, sectionTermId: string }> {
  const role = position.perCharacter && characterName ? characterName : position.creditRole ?? position.name
  if (position.creditSectionTermId) return { role, sectionTermId: position.creditSectionTermId }
  const fallback = (await listTerms('core.credit-section')).find(t => t.slug === 'production-team') ?? (await listTerms('core.credit-section'))[0]
  if (!fallback) refuse('productions.team.no-section', 'There is no credit section to put this credit in.', { status: 409, remedy: 'Add a credit section, or give the position one.' })
  return { role, sectionTermId: fallback!.id }
}

const payload = (m: Pick<Member, 'id' | 'productionId' | 'accountId' | 'positionId'>) => ({ teamMemberId: m.id, productionId: m.productionId, accountId: m.accountId, positionId: m.positionId })

/** A credit of this person's on this production that no team row holds yet. */
async function adoptCredit(productionId: string, accountId: string, creditId: string): Promise<string> {
  const row = await useDb().get(sql`SELECT 1 FROM core_production_credits c WHERE c.id = ${creditId} AND c.production_id = ${productionId} AND ${inAccountScope('c.account_id', accountId)}
    AND NOT EXISTS (SELECT 1 FROM productions_team_members m WHERE m.credit_id = c.id AND m.left_on IS NULL)`)
  if (!row) refuse('productions.team.credit-taken', 'That credit is not this person\'s, or someone on the team already holds it.', { status: 409, remedy: 'Add them with a new credit instead.' })
  return creditId
}

export async function addMember(unit: UnitView, actor: Actor, productionId: string, input: z.infer<typeof addInput>): Promise<{ teamMemberId: string, creditId: string }> {
  const position = await usablePosition(input.positionId, input.characterName)
  await refuseIfOnTeam(productionId, input.accountId, position)
  const characterName = position.perCharacter ? input.characterName ?? null : null
  const credited = input.credit ?? (await useSetting('productions.team.offer-credits') as boolean)
  const creditId = input.creditId
    ? await adoptCredit(productionId, input.accountId, input.creditId)
    : await addCredit(unit, {
        productionId,
        creditedName: await accountLabel(input.accountId),
        ...await creditWords(position, characterName),
        accountId: input.accountId,
        ...(credited ? {} : { visibility: 'hidden' as const }),
      })
  const id = newId('ptm')
  unit.add({
    sql: `INSERT INTO productions_team_members (id, production_id, account_id, position_id, character_name, joined_on, credit_id, added_by, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    params: [id, productionId, input.accountId, position.id, characterName, input.joinedOn ?? await today(), creditId, actor.accountId ?? null, nowMs()],
  })
  closeByRule(unit, productionId, `team:${position.id}`, id)
  unit.audit({ action: 'create', record: ['productions.team-member', id], detail: { productionId, positionId: position.id, credited } })
  unit.announce('productions.team-member.added', payload({ id, productionId, accountId: input.accountId, positionId: position.id }), { record: ['core.production', productionId] })
  await tellAdded(unit, actor, { productionId, accountId: input.accountId, teamMemberId: id, position: characterName ?? position.name })
  return { teamMemberId: id, creditId }
}

/** PD-09: a new position or character; the credit follows unless the form says not to. */
export async function changeMember(unit: UnitView, member: Member, input: z.infer<typeof changeInput>): Promise<void> {
  if (member.leftOn !== null) refuse('productions.team.left', 'This person has left the team.', { status: 409, remedy: 'Add them again instead.' })
  const position = await usablePosition(input.positionId ?? member.positionId, input.characterName === undefined ? member.characterName : input.characterName)
  if (position.id !== member.positionId) await refuseIfOnTeam(member.productionId, member.accountId, position, member.id)
  const characterName = position.perCharacter ? (input.characterName === undefined ? member.characterName : input.characterName) : null
  unit.add({
    sql: 'UPDATE productions_team_members SET position_id = ?, character_name = ? WHERE id = ? AND position_id = ? AND left_on IS NULL',
    params: [position.id, characterName, member.id, member.positionId],
  }).expect(1, CHANGED)
  if (position.id !== member.positionId) {
    closeByRule(unit, member.productionId, `team:${position.id}`, member.id)
    if (!await otherHolder(member)) reopenByRule(unit, member.productionId, `team:${member.positionId}`)
  }
  if (input.updateCredit && member.creditId && await creditExists(member.creditId))
    await updateCredit(unit, member.creditId, await creditWords(position, characterName))
  unit.audit({ action: 'update', record: ['productions.team-member', member.id], detail: { positionId: position.id } })
}

const creditExists = async (id: string) => !!await first('SELECT 1 FROM core_production_credits WHERE id = ?', id)
const otherHolder = async (m: Member) => !!await first('SELECT 1 FROM productions_team_members WHERE production_id = ? AND position_id = ? AND left_on IS NULL AND id <> ?', m.productionId, m.positionId, m.id)

/** Leaving keeps the row and, unless asked, the credit. Returns whether the team still has a lead. */
export async function leaveTeam(unit: UnitView, member: Member, input: z.infer<typeof leaveInput>): Promise<{ noLead: boolean }> {
  const leftOn = input.leftOn ?? await today()
  if (leftOn < member.joinedOn) refuse('productions.team.left-before-joined', 'They cannot leave before they joined.', { status: 422, fields: { leftOn: `On or after ${member.joinedOn}.` } })
  const removing = input.removeCredit && member.creditId !== null && await creditExists(member.creditId)
  unit.add({
    sql: 'UPDATE productions_team_members SET left_on = ?, credit_id = ? WHERE id = ? AND left_on IS NULL',
    params: [leftOn, removing ? null : member.creditId, member.id],
  }).expect(1, { code: 'productions.team.left', reason: 'This person has already left the team.', remedy: 'Reload the page.' })
  if (removing) await removeCredit(unit, member.creditId!)
  if (!await otherHolder(member)) reopenByRule(unit, member.productionId, `team:${member.positionId}`)
  unit.audit({ action: 'update', record: ['productions.team-member', member.id], detail: { left: true, creditRemoved: removing } })
  unit.announce('productions.team-member.left', payload(member), { record: ['core.production', member.productionId] })
  const lead = await first(`SELECT 1 FROM productions_team_members m JOIN productions_positions p ON p.id = m.position_id
    WHERE m.production_id = ? AND m.left_on IS NULL AND p.lead = 1 AND m.id <> ?`, member.productionId, member.id)
  return { noLead: !lead }
}

type Row = Omit<TeamRow, 'lead'> & { lead: number }

/** PD-04: a production's team in display order, by department, then position; a merged person once. */
export async function teamOf(productionId: string, options: { includeLeft?: boolean } = {}): Promise<TeamRow[]> {
  const rows = await all<Omit<Row, 'name'>>(`SELECT m.id AS teamMemberId, m.account_id AS accountId, m.position_id AS positionId, pos.name AS positionName,
      pos.department_term_id AS departmentTermId, d.slug AS departmentSlug, d.label AS departmentLabel, pos.lead, m.character_name AS characterName, m.joined_on AS joinedOn, m.left_on AS leftOn,
      m.credit_id AS creditId, (SELECT visibility FROM core_production_credits c WHERE c.id = m.credit_id) AS creditVisibility
    FROM productions_team_members m JOIN productions_positions pos ON pos.id = m.position_id JOIN core_terms d ON d.id = pos.department_term_id
    WHERE m.production_id = ? ${options.includeLeft ? '' : 'AND m.left_on IS NULL'}
    ORDER BY m.left_on IS NOT NULL, d.sort, d.id, pos.sort, pos.name COLLATE NOCASE, m.joined_on, m.id`, productionId)
  const seen = new Set<string>()
  const out: TeamRow[] = []
  for (const { lead, ...r } of rows) {
    const accountId = await canonicalAccount(r.accountId)
    const key = `${accountId}:${r.positionId}:${r.leftOn ?? ''}`
    if (seen.has(key)) continue
    seen.add(key)
    out.push({ ...r, accountId, name: await accountLabel(accountId), lead: !!lead })
  }
  return out
}
