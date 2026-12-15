// What a change changed (docs/specs/audit): the fields an update moved, with values only for internal
// columns; whose data an entry is about; a record's history panel; and a person's Activity tab.
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { sql } from 'drizzle-orm'
import { createUnit } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { accounts } from '../../../core/server/db/identity'
import { venues } from '../../../core/server/db/domain'
import history from '../../../core/server/api/core/history.get'
import personActivity from '../../server/api/audit/accounts/[id].get'
import { call, inContext, person, rows, server } from '../../../../tests/integration/helpers'
import type { PersonEntry } from '../../shared/activity'

const handle = server({
  'GET /api/core/history': history,
  'GET /api/audit/accounts/:id': personActivity,
})

const staff = person(['core.audit.view', 'core.history.view'])
const member = person([])
const venueId = 'ven_01auditchanges0000000000'

const audit = (actor: typeof staff, write: (unit: ReturnType<typeof createUnit>) => void) => inContext(async () => {
  const unit = createUnit()
  unit.add(sql`UPDATE core_venues SET state = state WHERE id = ${venueId}`)
  write(unit)
  return unit.commit()
}, actor)

beforeAll(async () => {
  const now = Date.now()
  for (const [a, name] of [[staff, 'Sasha Staff'], [member, 'Morgan Member']] as const)
    await rows('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, \'self\', ?, ?)', a.accountId, name, now, now)
  await rows('INSERT INTO core_venues (id, slug, name, state, created_at) VALUES (?, ?, ?, ?, ?)', venueId, 'audit-changes-hall', 'Old Hall', 'active', now)
  await audit(staff, unit => unit.audit({
    action: 'update',
    record: ['core.venue', venueId],
    change: { table: venues, before: { name: 'Old Hall', state: 'active', postcode: 'NG7 2RD' }, after: { name: 'New Hall', state: 'archived', postcode: 'NG7 2RD' } },
  }))
  await audit(staff, unit => unit.audit({ action: 'update', record: ['core.account', member.accountId!], change: { table: accounts, before: { name: 'Morgan Member' }, after: { name: 'Morgan M' } } }))
  await audit(member, unit => unit.audit({ action: 'update', record: ['core.venue', venueId], subject: member.accountId! }))
})
afterEach(() => resetRateLimits())

const entryFor = async (recordType: string, recordId: string) =>
  (await rows<{ changes: string | null, subject_account_id: string | null }>('SELECT changes, subject_account_id FROM core_audit WHERE record_type = ? AND record_id = ? ORDER BY at, id', recordType, recordId))

describe('the fields a change changed', () => {
  it('keeps which fields moved, with values only for internal columns', async () => {
    const [first] = await entryFor('core.venue', venueId)
    expect(JSON.parse(first!.changes!)).toEqual([{ field: 'name' }, { field: 'state', from: 'active', to: 'archived' }])
  })

  it('never keeps a personal value, old or new', async () => {
    const [entry] = await entryFor('core.account', member.accountId!)
    expect(JSON.parse(entry!.changes!)).toEqual([{ field: 'name' }])
    expect(entry!.changes).not.toContain('Morgan')
  })

  it('reads a row keyed by SQL column as well as by field', async () => {
    const committed = await audit(staff, unit => unit.audit({ action: 'update', record: ['core.venue', venueId], change: { table: venues, before: { access_info: null }, after: { access_info: 'Step-free' } } }))
    const [row] = await rows<{ changes: string }>('SELECT changes FROM core_audit WHERE unit_id = ?', committed.unitId)
    expect(JSON.parse(row!.changes)).toEqual([{ field: 'accessInfo' }])
  })

  it('shows them in the record\'s history panel', async () => {
    const response = await call(handle, 'GET', `/api/core/history?type=core.venue&id=${venueId}`, { actor: staff })
    const { entries } = await response.json() as { entries: { changes: { field: string }[] }[] }
    expect(entries.map(e => e.changes.map(c => c.field))).toContainEqual(['name', 'state'])
  })
})

describe('whose data an entry is about', () => {
  it('takes a person\'s own account record as its subject, or the subject a module names', async () => {
    expect((await entryFor('core.account', member.accountId!))[0]!.subject_account_id).toBe(member.accountId)
    const venueEntries = await entryFor('core.venue', venueId)
    expect(venueEntries[0]!.subject_account_id).toBeNull()
    expect(venueEntries.some(e => e.subject_account_id === member.accountId)).toBe(true)
  })
})

describe('a person\'s Activity tab', () => {
  const read = async (actor = staff) => call(handle, 'GET', `/api/audit/accounts/${member.accountId}`, { actor })

  it('lists what they did and what others did to their records, newest first', async () => {
    const { entries: all } = await (await read()).json() as { entries: PersonEntry[] }
    const entries = all.filter(e => e.action !== 'read')
    expect(entries.map(e => [e.recordType, e.theirs, e.who])).toEqual([
      ['core.venue', true, 'Morgan Member'],
      ['core.account', false, 'Sasha Staff'],
    ])
    expect(entries[1]).toMatchObject({ action: 'update', changes: [{ field: 'name' }] })
    expect(entries.every(e => e.unitId?.startsWith('unt_'))).toBe(true)
  })

  it('is refused to someone who may not read the audit log, and reading it is itself recorded', async () => {
    expect((await read(member)).status).toBe(403)
    const [read_] = await rows<{ n: number }>('SELECT count(*) AS n FROM core_audit WHERE action = ? AND record_type = ? AND record_id = ?', 'read', 'core.account', member.accountId)
    expect(read_!.n).toBeGreaterThan(0)
  })
})
