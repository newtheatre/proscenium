// COM-23: the health checks (a notice with no progress, lists that cannot work as set up, sign-up
// confirmations not arriving) and the line on core's confirmation of a change to a performance.
import { beforeAll, describe, expect, it } from 'vitest'
import { newId, nowMs, usePoint } from '#kit'
import type { ChangeImpact } from '#modules/core'
import { healthProblems } from '../../../core/server/interface/health'
import { inContext, rows, setModule } from '../../../../tests/integration/helpers'

const HOUR = 3_600_000
const problem = async (id: string) => (await inContext(() => healthProblems())).find(p => p.id === id)

async function campaign(name: string, state: string, updatedAt: number, about?: string): Promise<string> {
  const id = newId('cam')
  await rows(`INSERT INTO communications_campaigns (id, kind, side, name, subject, channels, state, about_type, about_id, created_at, updated_at)
    VALUES (?, 'notice', 'audience', ?, 'A change', '["email"]', ?, ?, ?, ?, ?)`, id, name, state, about ? 'core.performance' : null, about ?? null, updatedAt, updatedAt)
  return id
}

async function list(name: string, joinMode: string, sourceKey: string | null = null): Promise<string> {
  const id = newId('cml')
  await rows(`INSERT INTO communications_lists (id, key, name, side, join_mode, source_key, basis, state, created_at, updated_at)
    VALUES (?, ?, ?, 'audience', ?, ?, ?, 'active', 0, 0)`, id, `list-${id.slice(-8).toLowerCase().replace(/[^a-z0-9]/g, 'x')}`, name, joinMode, sourceKey, joinMode === 'automatic' ? 'existing-customer' : 'consent')
  return id
}

async function confirmation(state: string): Promise<void> {
  const id = newId('ntf')
  await rows('INSERT INTO core_notifications (id, type_key, side, locale, created_at) VALUES (?, \'communications.subscription.confirm\', \'audience\', \'en-GB\', ?)', id, nowMs())
  await rows('INSERT INTO core_notification_deliveries (id, notification_id, side, channel, state, created_at) VALUES (?, ?, \'audience\', \'email\', ?, ?)', newId('ndl'), id, state, nowMs())
}

beforeAll(() => setModule('communications', true))

describe('Communications health (COM-23)', () => {
  it('reports a notice preparing or sending with no progress past the stuck-after setting', async () => {
    expect(await problem('communications.campaigns-stuck')).toBeUndefined()
    await campaign('Moving notice', 'sending', nowMs())
    await campaign('Waiting notice', 'scheduled', nowMs() - 5 * HOUR)
    expect(await problem('communications.campaigns-stuck')).toBeUndefined()
    await campaign('Stalled notice', 'sending', nowMs() - 2 * HOUR)
    const found = await problem('communications.campaigns-stuck')
    expect(found).toMatchObject({ state: 'failing', to: '/console/communications/notices' })
    expect(found!.sentence).toContain('Stalled notice')
    expect(found!.sentence).not.toContain('Moving notice')
  })

  it('reports a consent list with no wording and an automatic list whose source has gone', async () => {
    const worded = await list('Worded list', 'open')
    await rows('INSERT INTO communications_consent_wordings (id, list_id, locale, version, text, created_at) VALUES (?, ?, \'en-GB\', 1, \'Yes, email me.\', 0)', newId('cwd'), worded)
    await list('Box office buyers', 'automatic', 'communications.list-subscribers')
    expect(await problem('communications.lists')).toBeUndefined()
    await list('Unworded list', 'open')
    await list('Orphaned list', 'automatic', 'gone.module-source')
    const found = await problem('communications.lists')
    expect(found).toMatchObject({ state: 'warning', to: '/console/communications/lists' })
    expect(found!.sentence).toContain('No consent wording on Unworded list')
    expect(found!.sentence).toContain('The source of Orphaned list')
    expect(found!.sentence).not.toMatch(/Worded list,|Box office buyers/)
  })

  it('reports sign-up confirmations when most in the last week failed or bounced', async () => {
    await confirmation('failed')
    await confirmation('bounced')
    expect(await problem('communications.confirmations')).toBeUndefined()
    await confirmation('sent')
    await confirmation('failed')
    expect(await problem('communications.confirmations')).toMatchObject({ state: 'failing', sentence: '3 of the last 4 sign-up confirmations failed or bounced.' })
  })
})

describe('the line on a change to a performance (COM-23)', () => {
  const lines = (performanceId: string, kind: 'cancel' | 'capacity') => inContext(async () => {
    const [notices] = (await usePoint<ChangeImpact>('core.change-impact')).filter(c => c.id === 'communications.notices')
    return notices!.value.impact({ record: { type: 'core.performance', id: performanceId }, kind }, { accountId: null } as never)
  })

  it('counts notices about the performance still to go out, for a cancel, reschedule or move', async () => {
    const performance = newId('prf')
    expect(await lines(performance, 'cancel')).toEqual([])
    await campaign('Tonight\'s notice', 'scheduled', nowMs(), performance)
    await campaign('Old notice', 'sent', nowMs(), performance)
    expect(await lines(performance, 'cancel')).toEqual(['1 notice about this performance is still to go out as written. Check its wording, or cancel it.'])
    await campaign('Second notice', 'paused', nowMs(), performance)
    expect((await lines(performance, 'cancel'))[0]).toMatch(/^2 notices about this performance/)
    expect(await lines(performance, 'capacity')).toEqual([])
  })
})
