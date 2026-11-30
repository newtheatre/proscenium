// Membership's figures for Reports (REP-22, absorbing MEM-50): members on a day as a level, and the
// joiners, renewals and lapses in a period, by month and scheme.
import { beforeAll, describe, expect, it } from 'vitest'
import { newId } from '#kit'
import { readMeasure } from '#modules/core'
import { readyMadeReports } from '../../../reports/server/ready-made'
import { inContext, person, rows, setModule } from '../../../../tests/integration/helpers'
import { applicant, ready, scheme } from './stage'

const reader = person(['membership.membership.view'])
const YEAR = { from: '2026-01-01', to: '2026-11-17' }
let schemeId = ''

async function hold(accountId: string, startsOn: string, endsOn: string, extra: { renews?: string, state?: string, endedAt?: number, activated?: boolean } = {}): Promise<string> {
  const id = newId('mshp')
  await rows(`INSERT INTO membership_memberships (id, account_id, scheme_id, realm, state, origin, renews_id, starts_on, ends_on, needs_verification, needs_approval, needs_payment, activated_at, ended_at, end_reason, created_at, updated_at)
    VALUES (?, ?, ?, 'members', ?, ?, ?, ?, ?, 0, 0, 0, ?, ?, ?, 0, 0) RETURNING id`, id, accountId, schemeId, extra.state ?? 'active', extra.renews ? 'renewed' : 'added', extra.renews ?? null,
  startsOn, endsOn, extra.activated === false ? null : 1, extra.endedAt ?? null, extra.endedAt ? 'by-staff' : null)
  return id
}
const read = (id: string, query: Record<string, unknown> = {}) => inContext(() => readMeasure(`membership.${id}`, { ...YEAR, by: [], ...query } as never, reader), reader)
const byMonth = (answer: Awaited<ReturnType<typeof read>>) => answer.state === 'ok' ? Object.fromEntries(answer.rows.map(r => [r.keys.month, r.value])) : answer

beforeAll(async () => {
  await ready()
  await setModule('reports', true)
  schemeId = await scheme()
  const [a, b, c, d, e] = await Promise.all(['Ada', 'Bea', 'Cal', 'Dee', 'Eve'].map(name => applicant(name)))
  await hold(a!.accountId!, '2026-03-01', '2027-02-28')
  const first = await hold(b!.accountId!, '2025-10-01', '2026-09-30')
  await hold(b!.accountId!, '2026-10-01', '2027-09-30', { renews: first })
  await hold(c!.accountId!, '2025-11-01', '2026-10-31')
  await hold(d!.accountId!, '2026-06-01', '2027-05-31', { state: 'ended', endedAt: Date.UTC(2026, 7, 15, 12) })
  await hold(e!.accountId!, '2026-11-01', '2027-10-31', { state: 'pending', activated: false })
})

describe('Membership\'s figures (REP-22)', () => {
  it('counts the people holding a membership on the last day, and on each month\'s last day', async () => {
    expect(await read('holders')).toEqual({ state: 'ok', rows: [{ keys: {}, value: 2 }] })
    expect(await read('holders', { by: ['membership.scheme'] })).toEqual({ state: 'ok', rows: [{ keys: { 'membership.scheme': schemeId }, value: 2 }] })
    expect(byMonth(await read('holders', { from: '2026-07-01', by: ['month'] }))).toEqual({ '2026-07': 4, '2026-08': 3, '2026-09': 3, '2026-10': 3, '2026-11': 2 })
  })

  it('counts joiners and renewals by the month they started, and lapses by the month they ran out', async () => {
    expect(byMonth(await read('joiners', { by: ['month'] }))).toEqual({ '2026-03': 1, '2026-06': 1 })
    expect(byMonth(await read('renewals', { by: ['month'] }))).toEqual({ '2026-10': 1 })
    expect(byMonth(await read('lapsed', { by: ['month'] }))).toEqual({ '2026-10': 1 })
  })

  it('offers the year\'s Membership report, and needs membership.membership.view', async () => {
    expect((await inContext(() => readyMadeReports())).map(r => r.report.id)).toContain('membership.year')
    const nobody = person([])
    expect(await inContext(() => readMeasure('membership.joiners', { ...YEAR, by: [] }, nobody), nobody).catch(e => e.code)).toBe('core.access.denied')
  })
})
