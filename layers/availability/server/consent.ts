// AV-31 (I1, I2): a Google or Microsoft calendar the person gave consent for. The same provider
// account again replaces the old connection's token rather than adding a second connection.
import { sql } from 'drizzle-orm'
import { inAccountScope, newId, nowMs, refuse, useDb, useSetting, type UnitView } from '#kit'
import type { CalendarConsentGiven, CalendarProvider } from '#modules/core'
import { roomForOne } from './calendars'

const LABELS: Record<CalendarProvider, string> = { google: 'Google', microsoft: 'Microsoft' }

/** Offered while the kind's switch is on; core checks the provider is set up. */
export async function offers(provider: CalendarProvider): Promise<boolean> {
  return !!await useSetting(`availability.import.${provider}`)
}

/** Keeps the consent and queues the first read; the page then asks the person to name it (S14). */
export async function received(unit: UnitView, consent: CalendarConsentGiven): Promise<string> {
  const { accountId, provider, subject, token } = consent
  if (!await offers(provider)) refuse('availability.calendar.off', 'This calendar cannot be connected here.', { status: 403 })
  const same = (await useDb().all<{ id: string }>(sql`SELECT id FROM availability_calendar_connections
    WHERE ${inAccountScope('account_id', accountId)} AND kind = ${provider} AND provider_subject = ${subject}`))[0]
  const at = nowMs()
  if (same) {
    unit.add(sql`UPDATE availability_calendar_connections SET token = ${token}, state = 'active', failures = 0, last_tried_at = NULL, updated_at = ${at} WHERE id = ${same.id}`).expect(1)
    unit.audit({ action: 'update', record: ['availability.calendar', same.id], subject: accountId, detail: { reconnected: provider } })
    unit.enqueue('availability.refresh-calendar', { connectionId: same.id })
    return `/members/availability/calendars?connected=${same.id}`
  }
  await roomForOne(accountId)
  const id = newId('avcc')
  unit.add(sql`INSERT INTO availability_calendar_connections (id, account_id, kind, label, token, provider_subject, tentative_as, state, failures, created_at, updated_at)
    VALUES (${id}, ${accountId}, ${provider}, ${LABELS[provider]}, ${token}, ${subject}, 'maybe', 'active', 0, ${at}, ${at})`)
  unit.audit({ action: 'create', record: ['availability.calendar', id], subject: accountId, detail: { kind: provider } })
  unit.enqueue('availability.refresh-calendar', { connectionId: id })
  return `/members/availability/calendars?connected=${id}`
}
