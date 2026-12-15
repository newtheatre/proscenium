// The audit ratchet's eyes in each integration file (U10): which routes, jobs, listeners and tasks
// committed changes (a refusal changes nothing), and how many carried no audit entry naming a record.
import { env } from './helpers'

export type AuditSeen = Record<string, { units: number, bare: number }>

/** Sources seen in this file's database, keyed `<kind> <name>`, such as `route POST /api/seats/:id/sell`. */
export async function auditSeen(): Promise<AuditSeen> {
  const { results } = await env.DB.prepare(`SELECT u.source_kind AS kind, u.source AS name, COUNT(*) AS units,
      SUM(CASE WHEN EXISTS (SELECT 1 FROM core_audit a WHERE a.unit_id = u.id AND a.record_id IS NOT NULL) THEN 0 ELSE 1 END) AS bare
    FROM core_audit_units u WHERE u.source_kind <> 'kit' AND u.allowed_by IS NOT 'refused' GROUP BY u.source_kind, u.source`).all<{ kind: string, name: string | null, units: number, bare: number }>()
  return Object.fromEntries(results.map(r => [`${r.kind} ${r.name ?? ''}`.trim(), { units: r.units, bare: r.bare }]))
}
