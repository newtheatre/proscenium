// PD-09 and PD-10: the team's side effects. A person added is told; a current member whose credit was
// removed in core gets a hidden one back, so core's own team fact still counts them.
import { all, first } from '#kit'
import type { Actor, UnitView } from '#kit'
import { accountLabel, addCredit, listTerms, notify } from '#modules/core'

/** PD-10: the person hears they are on the team, unless they added themselves. */
export async function tellAdded(unit: UnitView, actor: Actor, added: { productionId: string, accountId: string, teamMemberId: string, position: string }): Promise<void> {
  if (actor.accountId === added.accountId) return
  const production = await first<{ title: string }>('SELECT title FROM core_productions WHERE id = ?', added.productionId)
  await notify(unit, 'productions.team.added', {
    to: [{ accountId: added.accountId, dedupeKey: `team-added:${added.teamMemberId}`, variables: { production: production?.title ?? '', position: added.position } }],
    subject: ['core.production', added.productionId],
  })
}

/** Daily (PD-09): each current member whose core credit is gone gets a hidden one, written as their position reads. */
export async function restoreCredits(unit: UnitView): Promise<number> {
  const rows = await all<{ id: string, productionId: string, accountId: string, role: string, sectionTermId: string | null }>(`SELECT m.id, m.production_id AS productionId, m.account_id AS accountId,
      CASE WHEN pos.per_character = 1 AND m.character_name IS NOT NULL THEN m.character_name ELSE coalesce(pos.credit_role, pos.name) END AS role, pos.credit_section_term_id AS sectionTermId
    FROM productions_team_members m JOIN productions_positions pos ON pos.id = m.position_id
    WHERE m.left_on IS NULL AND (m.credit_id IS NULL OR NOT EXISTS (SELECT 1 FROM core_production_credits c WHERE c.id = m.credit_id))`)
  if (!rows.length) return 0
  const sections = await listTerms('core.credit-section')
  const fallback = (sections.find(t => t.slug === 'production-team') ?? sections[0])?.id
  let restored = 0
  for (const r of rows) {
    const sectionTermId = r.sectionTermId ?? fallback
    if (!sectionTermId) continue
    const creditId = await addCredit(unit, { productionId: r.productionId, creditedName: await accountLabel(r.accountId), role: r.role, sectionTermId, accountId: r.accountId, visibility: 'hidden' })
    unit.add({ sql: 'UPDATE productions_team_members SET credit_id = ? WHERE id = ? AND left_on IS NULL', params: [creditId, r.id] })
    unit.audit({ action: 'update', record: ['productions.team-member', r.id], detail: { creditRestored: true } })
    restored++
  }
  return restored
}
