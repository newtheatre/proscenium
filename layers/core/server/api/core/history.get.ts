// A record's history panel (UI-12): who changed what and when, from the audit trail. Entries hold
// ids, codes and numbers, never a person's words, so the panel shows no free text.
import { z } from 'zod'
import { all, defineRoute, type FieldChange } from '#kit'

const MOST_ENTRIES = 50 // not-policy: one page of history

export default defineRoute({
  ability: 'core.history.view',
  rateLimit: 'default',
  input: z.object({ type: z.string().max(100), id: z.string().max(100) }), // not-policy: sane lengths for a record's type and id
}, async (_event, { input }) => {
  const rows = await all<{ at: number, actor_name: string | null, actor_kind: string, action: string, ability: string | null, detail: string | null, changes: string | null }>(
    `SELECT at, actor_name, actor_kind, action, ability, detail, changes FROM core_audit
      WHERE record_type = ? AND record_id = ? ORDER BY at DESC LIMIT ${MOST_ENTRIES}`, input.type, input.id)
  return {
    entries: rows.map((r) => {
      const detail = r.detail ? JSON.parse(r.detail) as Record<string, unknown> : {}
      return { at: r.at, who: r.actor_name, kind: r.actor_kind, action: r.action, ability: r.ability, detail, changes: changesOf(r.changes, detail) }
    }),
  }
})

/** The fields an entry changed: the kit's own record of them, else the names a module listed in its detail. */
function changesOf(changes: string | null, detail: Record<string, unknown>): FieldChange[] {
  if (changes) return JSON.parse(changes) as FieldChange[]
  return Array.isArray(detail.fields) ? detail.fields.filter((f): f is string => typeof f === 'string').map(field => ({ field })) : []
}
