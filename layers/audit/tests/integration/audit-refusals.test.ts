// Refused attempts and the audit in a person's download (docs/specs/audit): a signed-in person turned
// away by an ability is recorded, visitors are not, and a download says what others did to the person's records.
import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { createUnit } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { buildExport } from '../../../core/server/identity/export'
import activity from '../../server/api/audit/activity.get'
import { call, inContext, person, rows, server } from '../../../../tests/integration/helpers'
import type { Activity } from '../../shared/activity'

const handle = server({ 'GET /api/audit/activity': activity })
const auditor = person(['core.audit.view'])
const nosy = person([])
const member = person([])

beforeAll(async () => {
  const now = Date.now()
  for (const [a, name] of [[nosy, 'Nico Nosy'], [member, 'Mo Member'], [auditor, 'Aud Itor']] as const)
    await rows('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, \'self\', ?, ?)', a.accountId, name, now, now)
})
afterEach(() => resetRateLimits())

describe('a refused attempt', () => {
  it('is recorded with who tried, what they asked for and why it was refused', async () => {
    expect((await call(handle, 'GET', '/api/audit/activity', { actor: nosy })).status).toBe(403)
    const [entry] = await rows<{ action: string, ability: string, allowed_by: string, detail: string, unit_id: string }>('SELECT action, ability, allowed_by, detail, unit_id FROM core_audit WHERE actor_account_id = ?', nosy.accountId)
    expect(entry).toMatchObject({ action: 'refuse', ability: 'core.audit.view', allowed_by: 'refused' })
    expect(JSON.parse(entry!.detail).code).toBeTruthy()
    const [unit] = await rows<{ source: string, writes: string }>('SELECT source, writes FROM core_audit_units WHERE id = ?', entry!.unit_id)
    expect(unit).toEqual({ source: 'GET /api/audit/activity', writes: '{}' })
  })

  it('is not recorded for a visitor who is not signed in', async () => {
    const before = (await rows<{ n: number }>('SELECT count(*) AS n FROM core_audit WHERE action = \'refuse\''))[0]!.n
    expect((await call(handle, 'GET', '/api/audit/activity')).status).toBe(401)
    expect((await rows<{ n: number }>('SELECT count(*) AS n FROM core_audit WHERE action = \'refuse\''))[0]!.n).toBe(before)
  })

  it('shows in the audit log under Refused', async () => {
    const response = await call(handle, 'GET', '/api/audit/activity?view=refused', { actor: auditor })
    const { rows: listed } = await response.json() as { rows: Activity[] }
    expect(listed.length).toBeGreaterThan(0)
    expect(listed.every(r => r.allowedBy === 'refused')).toBe(true)
    expect(listed.find(r => r.who?.id === nosy.accountId)).toMatchObject({ ability: 'core.audit.view', entries: [{ action: 'refuse' }] })
  })
})

describe('a person\'s download', () => {
  it('says what others did to their records, naming no one, and leaves out what they did themselves', async () => {
    await inContext(async () => {
      const unit = createUnit()
      unit.audit({ action: 'update', record: ['core.account', member.accountId!], detail: { addressVerified: 'acem_1' } })
      return unit.commit()
    }, auditor)
    await inContext(async () => {
      const unit = createUnit()
      unit.audit({ action: 'update', record: ['core.account', member.accountId!] })
      return unit.commit()
    }, member)
    const bytes = await inContext(() => buildExport(member.accountId!))
    const text = new TextDecoder().decode(bytes)
    expect(text).toContain('records/core/done-to-your-records.json')
    // Files are stored, so each one's JSON follows its name in its local header.
    const start = text.indexOf('done-to-your-records.json[') + 'done-to-your-records.json'.length
    const done = JSON.parse(text.slice(start, text.indexOf('\n]', start) + 2)) as Record<string, unknown>[]
    expect(done).toEqual([expect.objectContaining({ action: 'update', record_type: 'core.account', record_id: member.accountId, done_by: 'another person' })])
    expect(text.slice(start, text.indexOf('\n]', start))).not.toContain('Aud Itor')
  })
})
