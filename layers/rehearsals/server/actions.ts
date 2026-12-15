// R2, R3: open actions in sent reports for the person's departments. A department lead sees their
// department's; a department with no lead on the team falls back to every lead of the production.
import { all } from '#kit'
import { listTeam, teamPositionsOf } from '#modules/productions'
import type { OpenAction } from '../shared/actions'

interface ActionRow { id: string, production_id: string, department_term_id: string, title: string, slug: string, call: string, starts_at: number, department: string, body: string }

/** The productions the person leads in, each with the departments that answer to them. */
async function departmentsLed(accountId: string): Promise<Map<string, (departmentTermId: string) => boolean>> {
  const led = [...new Set((await teamPositionsOf(accountId)).filter(p => p.lead).map(p => p.productionId))]
  const out = new Map<string, (departmentTermId: string) => boolean>()
  for (const productionId of led) {
    const leads = (await listTeam(productionId)).filter(m => m.lead)
    const mine = new Set(leads.filter(m => m.accountId === accountId).map(m => m.departmentTermId)) // exact-account: listTeam resolves merges
    const withLead = new Set(leads.map(m => m.departmentTermId))
    out.set(productionId, d => mine.has(d) || !withLead.has(d))
  }
  return out
}

export async function openActions(accountId: string): Promise<OpenAction[]> {
  const led = await departmentsLed(accountId)
  if (!led.size) return []
  const rows = await all<ActionRow>(`SELECT n.id, c.production_id, n.department_term_id, p.title, p.slug, coalesce(c.title, k.label) AS call, c.starts_at, d.label AS department, n.body
    FROM rehearsals_report_notes n JOIN rehearsals_reports r ON r.id = n.report_id JOIN rehearsals_calls c ON c.id = r.call_id
    JOIN core_productions p ON p.id = c.production_id JOIN core_terms d ON d.id = n.department_term_id JOIN core_terms k ON k.id = c.kind_term_id
    WHERE r.state = 'sent' AND n.is_action = 1 AND n.done_at IS NULL AND c.production_id IN (SELECT value FROM json_each(?))
    ORDER BY c.starts_at, n.created_at, n.id`, JSON.stringify([...led.keys()]))
  return rows.filter(r => led.get(r.production_id)!(r.department_term_id))
    .map(r => ({ noteId: r.id, productionTitle: r.title, slug: r.slug, call: r.call, startsAt: r.starts_at, department: r.department, body: r.body }))
}
