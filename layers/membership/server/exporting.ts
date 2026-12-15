// Exporting the members list (MEM-27): the view on screen, made as a CSV file by a bulk job and kept
// in Files on the requester's account, which only they can open, until membership.retention.export-keep-for
// runs out. They are told when it is ready. The request is audited as the export.
import { nowMs, useSetting, type Actor, type UnitView } from '#kit'
import { notify, storeFile } from '#modules/core'
import { EXPORT_LIMIT, readMembers } from './members'

export const EXPORT_SLOT = 'membership.members-export'
export const EXPORT_JOB = 'membership.export-members'

export type ListQuery = Record<string, string | string[] | undefined>

/** Queues the export of the view `query` names, for the person asking. */
export function queueExport(unit: UnitView, actor: Actor, query: ListQuery): void {
  unit.enqueue(EXPORT_JOB, { accountId: actor.accountId!, query })
  unit.audit({ action: 'export', ability: 'membership.membership.export', detail: { queued: true, limit: EXPORT_LIMIT } })
}

// A cell a spreadsheet would read as a formula starts with a quote mark instead.
const cell = (value: string | number | null) => {
  const text = value === null ? '' : String(value)
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** Makes the file as the requester, whose export the route allowed, keeps it on their account and tells them. */
export async function makeExport(view: UnitView, accountId: string, query: ListQuery): Promise<void> {
  const actor: Actor = { kind: 'person', accountId }
  const { rows } = await readMembers(query, actor, view, true)
  const lines = [['Name', 'Member number', 'Scheme', 'Status', 'Until', 'Joined'], ...rows.map(r => [r.name, r.number, r.scheme, r.status, r.until, r.joined])]
  const csv = lines.map(l => l.map(cell).join(',')).join('\n') + '\n'
  const keepFor = await useSetting('membership.retention.export-keep-for') as number
  const fileId = await storeFile(view, { slot: EXPORT_SLOT, ownerType: 'core.account', ownerId: accountId, title: 'members.csv', bytes: new TextEncoder().encode(csv), mediaType: 'text/csv', expiresAt: nowMs() + keepFor * 1000 }) // not-policy: seconds to milliseconds
  await notify(view, 'membership.export-ready', { to: accountId, variables: { file: fileId, rows: String(rows.length) }, dedupeKey: `export:${fileId}` })
}
