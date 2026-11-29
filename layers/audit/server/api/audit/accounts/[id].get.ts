// A person's Activity tab: what they did and what was done to their records, newest first, from
// the audit entries (which go back further than the unit records). Merged accounts count as one.
import { getRouterParam } from 'nuxt/server'
import { accountScopeIds, all, defineRoute } from '#kit'
import { accountLabels } from '#modules/core'
import type { FieldChange, PersonEntry } from '../../../../shared/activity'
import { recordTitles } from '../../../activity'

const MOST_ENTRIES = 50 // not-policy: one page; the audit log filtered to the person has the rest

interface Row { at: number, unit_id: string | null, actor_account_id: string | null, actor_kind: string, action: string, ability: string | null, record_type: string | null, record_id: string | null, changes: string | null }

// A unit that wrote nothing tracked (a read, a sign-in) left no record to open, so its id is dropped.
const COLUMNS = 'id, at, unit_id AS entry_unit, actor_account_id, actor_kind, action, ability, record_type, record_id, changes'
const IN_SCOPE = 'IN (SELECT value FROM json_each(?1))'

export default defineRoute({
  ability: 'core.audit.view',
  record: event => ['core.account', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record }) => {
  const scope = await accountScopeIds(record!.id)
  // Each part reads by its own index. A core.account entry from before subjects were kept is about its record.
  const rows = await all<Row>(
    `SELECT e.*, u.id AS unit_id FROM (
       SELECT ${COLUMNS} FROM core_audit WHERE actor_account_id ${IN_SCOPE}
       UNION SELECT ${COLUMNS} FROM core_audit WHERE subject_account_id ${IN_SCOPE}
       UNION SELECT ${COLUMNS} FROM core_audit WHERE record_type = 'core.account' AND record_id ${IN_SCOPE}
     ) e LEFT JOIN core_audit_units u ON u.id = e.entry_unit ORDER BY e.at DESC, e.id DESC LIMIT ${MOST_ENTRIES}`, JSON.stringify(scope))
  const titles = await recordTitles(rows)
  const names = await accountLabels([...new Set(rows.flatMap(r => r.actor_account_id ?? []))])
  const entries: PersonEntry[] = rows.map(r => ({
    at: r.at,
    unitId: r.unit_id,
    who: r.actor_account_id ? names[r.actor_account_id] ?? 'Former member' : null,
    actorKind: r.actor_kind,
    theirs: !!r.actor_account_id && scope.includes(r.actor_account_id),
    action: r.action,
    ability: r.ability,
    recordType: r.record_type,
    recordId: r.record_id,
    ...titles.get(`${r.record_type}:${r.record_id}`),
    ...(r.changes ? { changes: JSON.parse(r.changes) as FieldChange[] } : {}),
  }))
  return { entries }
})
