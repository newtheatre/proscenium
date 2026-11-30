// Rules L1 and L5 (CO-29): contacts are reminded once, companies.guests.remind-before ahead, of places
// still unnamed; at the deadline an open allocation closes, its unnamed places back on general sale
// unless companies.guests.keep-unnamed keeps them held for the box office to issue on the night.
import { all, defineTask, nowMs, theatreTimeZone, useSetting, type UnitView } from '#kit'
import { notify } from '#modules/core'
import { releaseHolds } from '../guests'

const SECOND = 1000 // not-policy: a duration setting is in seconds

interface Due { id: string, engagementId: string, companyId: string, title: string, left: number, namesDueAt: number }

async function remind(unit: UnitView, at: number): Promise<void> {
  const ahead = (await useSetting('companies.guests.remind-before') as number) * SECOND
  if (!ahead) return
  const due = await all<Due>(`SELECT a.id, a.engagement_id AS engagementId, e.company_id AS companyId, e.title, a.places - a.named AS "left", a.names_due_at AS namesDueAt
    FROM companies_allocations a JOIN companies_engagements e ON e.id = a.engagement_id
    WHERE a.state = 'open' AND a.named < a.places AND a.names_due_at > ?1 AND a.names_due_at - ?2 <= ?1 AND e.state <> 'cancelled'`, at, ahead)
  const when = new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeStyle: 'short', timeZone: await theatreTimeZone() })
  for (const a of due) {
    const contacts = await all<{ account_id: string }>('SELECT k.account_id FROM companies_contacts k WHERE k.company_id = ? AND k.ended_at IS NULL AND EXISTS (SELECT 1 FROM json_each(k.receives) r WHERE r.value = \'guests\')', a.companyId)
    if (!contacts.length) continue
    await notify(unit, 'companies.guests-due', {
      to: contacts.map(c => c.account_id),
      variables: { title: a.title, count: String(a.left), when: when.format(a.namesDueAt) },
      subject: ['companies.engagement', a.engagementId],
      dedupeKey: `companies:guests-due:${a.id}`,
    })
  }
}

export default defineTask(async (unit) => {
  const at = nowMs()
  await remind(unit, at)
  const closing = await all<{ id: string, engagementId: string, holdRef: string | null }>('SELECT id, engagement_id AS engagementId, hold_ref AS holdRef FROM companies_allocations WHERE state = \'open\' AND names_due_at <= ?', at)
  if (!closing.length) return
  const keep = !!await useSetting('companies.guests.keep-unnamed')
  const to = keep ? 'closed' : 'released'
  unit.add({ sql: 'UPDATE companies_allocations SET state = ?, updated_at = ? WHERE state = \'open\' AND names_due_at <= ?', params: [to, at, at] })
  if (!keep) await releaseHolds(unit, closing.map(a => a.holdRef))
  for (const a of closing) unit.audit({ action: 'state', record: ['companies.engagement', a.engagementId], detail: { allocationId: a.id, from: 'open', to } })
})
