// Rules L1 and L5 (CO-29): contacts are reminded once, companies.guests.remind-before ahead, of places
// still unnamed; at the deadline an open allocation closes, its unnamed places back on general sale
// unless companies.guests.keep-unnamed keeps them held for the box office to issue on the night.
// Reminders go set-wise in units of at most core.units.set-rows-limit; each allocation closes in its own unit.
import { all, defineTask, inOwnUnits, nowMs, theatreTimeZone, useSetting, type UnitView } from '#kit'
import { notify } from '#modules/core'
import { releaseHolds } from '../guests'

const SECOND = 1000 // not-policy: a duration setting is in seconds

interface Due { id: string, engagementId: string, accountId: string, title: string, left: number, namesDueAt: number }
interface Closing { id: string, engagementId: string, holdRef: string | null }

async function remind(at: number): Promise<void> {
  const ahead = (await useSetting('companies.guests.remind-before') as number) * SECOND
  if (!ahead) return
  const due = await all<Due>(`SELECT a.id, a.engagement_id AS engagementId, k.account_id AS accountId, e.title, a.places - a.named AS "left", a.names_due_at AS namesDueAt
    FROM companies_allocations a JOIN companies_engagements e ON e.id = a.engagement_id
    JOIN companies_contacts k ON k.company_id = e.company_id AND k.ended_at IS NULL AND EXISTS (SELECT 1 FROM json_each(k.receives) r WHERE r.value = 'guests')
    WHERE a.state = 'open' AND a.named < a.places AND a.names_due_at > ?1 AND a.names_due_at - ?2 <= ?1 AND e.state <> 'cancelled'
    ORDER BY a.id, k.account_id`, at, ahead)
  if (!due.length) return
  const when = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeStyle: 'short', timeZone: await theatreTimeZone() })
  const size = await useSetting('core.units.set-rows-limit') as number
  const chunks: Due[][] = []
  for (let i = 0; i < due.length; i += size) chunks.push(due.slice(i, i + size))
  await inOwnUnits(chunks, (unit, chunk) => notify(unit, 'companies.guests-due', {
    to: chunk.map(a => ({
      accountId: a.accountId,
      variables: { title: a.title, count: String(a.left), when: when.format(a.namesDueAt) },
      subject: ['companies.engagement', a.engagementId] as const,
      dedupeKey: `companies:guests-due:${a.id}`,
    })),
  }), { event: 'companies.guest-deadlines-failed', what: 'reminder' })
}

async function close(unit: UnitView, a: Closing, to: 'closed' | 'released', at: number): Promise<void> {
  unit.add({ sql: 'UPDATE companies_allocations SET state = ?, updated_at = ? WHERE id = ? AND state = \'open\' AND names_due_at <= ?', params: [to, at, a.id, at] })
    .expect(1, { code: 'companies.allocation.changed', reason: 'This allocation has already closed.' })
  if (to === 'released') await releaseHolds(unit, [a.holdRef])
  unit.audit({ action: 'state', record: ['companies.engagement', a.engagementId], detail: { allocationId: a.id, from: 'open', to } })
}

export default defineTask(async () => {
  const at = nowMs()
  await remind(at)
  const closing = await all<Closing>('SELECT id, engagement_id AS engagementId, hold_ref AS holdRef FROM companies_allocations WHERE state = \'open\' AND names_due_at <= ?', at)
  if (!closing.length) return
  const to = await useSetting('companies.guests.keep-unnamed') ? 'closed' : 'released'
  await inOwnUnits(closing, (unit, a) => close(unit, a, to, at), { event: 'companies.guest-deadlines-failed', what: 'allocation' })
})
