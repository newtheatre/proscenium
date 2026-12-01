// U8: a plan closes by itself the day after its season ends (plans.close-after), or by hand; a closed
// board takes no writes; reopening needs plan.manage and puts it back to published if it ever was.
import { describe, expect, it } from 'vitest'
import { createUnit, newId, nowMs } from '#kit'
import type { Actor } from '#kit'
import { call, inContext, rows, server } from '../../../../tests/integration/helpers'
import closePost from '../../server/api/programme-planning/plans/[id]/close.post'
import reopenPost from '../../server/api/programme-planning/plans/[id]/reopen.post'
import closePlans from '../../server/tasks/close-plans'
import { looker, programmer, req, season, started } from './stage'

const app = server({ 'POST /api/programme-planning/plans/:id/close': closePost, 'POST /api/programme-planning/plans/:id/reopen': reopenPost })
async function move(actor: Actor, planId: string, to: 'close' | 'reopen') {
  const response = await call(app, 'POST', `/api/programme-planning/plans/${planId}/${to}`, { actor, body: {}, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as { code?: string } }
}
const stateOf = async (planId: string) => (await rows<{ state: string }>('SELECT state FROM programme_planning_plans WHERE id = ?', planId))[0]!.state
const runTask = () => inContext(async () => {
  const unit = createUnit()
  await closePlans(unit.view(), { dueAt: nowMs() })
  await unit.commit()
})

describe('closing a plan (U8)', () => {
  it('closes the plans of seasons that ended at least a day ago, and leaves one ending today', async () => {
    // The clock is pinned at 24 November 2026; the setting's default is a day.
    const ended = await started((await season({ startsOn: '2026-10-01', endsOn: '2026-11-23' })).slug)
    const today = await started((await season({ startsOn: '2026-10-01', endsOn: '2026-11-24' })).slug)
    const later = await started((await season()).slug)
    await runTask()
    expect([await stateOf(ended), await stateOf(today), await stateOf(later)]).toEqual(['closed', 'planning', 'planning'])
    const added = await req(programmer, 'POST', `/api/programme-planning/plans/${ended}/entries`, { title: 'Too Late', kind: 'own' })
    expect(added.body.code).toBe('programme-planning.plan.closed')
  })

  it('closes and reopens by hand under plan.manage, back to published when it was', async () => {
    const planId = await started((await season()).slug)
    await rows('UPDATE programme_planning_plans SET state = \'published\', published_at = 1 WHERE id = ?', planId)
    expect((await move(looker, planId, 'close')).status).toBe(403)
    expect((await move(programmer, planId, 'close')).status).toBe(200)
    expect(await stateOf(planId)).toBe('closed')
    expect((await move(programmer, planId, 'close')).body.code).toBe('programme-planning.plan.closed')
    expect((await move(looker, planId, 'reopen')).status).toBe(403)
    expect((await move(programmer, planId, 'reopen')).status).toBe(200)
    expect(await stateOf(planId)).toBe('published')
    expect((await move(programmer, planId, 'reopen')).body.code).toBe('programme-planning.plan.not-closed')
  })
})
