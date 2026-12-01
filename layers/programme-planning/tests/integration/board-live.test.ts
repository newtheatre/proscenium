// P8: an open board hears that someone else changed the plan. Whoever may view the plan gets a pass to
// its own room, good only for them; anyone else gets nothing.
import { describe, expect, it } from 'vitest'
import { nowMs } from '#kit'
import { readTicket } from '#kit/realtime'
import ticketPost from '../../../core/server/api/core/realtime/ticket.post'
import liveGet from '../../server/api/programme-planning/plans/[id]/board/live.get'
import { call, env, person, server } from '../../../../tests/integration/helpers'
import { looker, programmer, season, started } from './stage'

const app = server({ 'GET /api/programme-planning/plans/:id/board/live': liveGet, 'POST /api/core/realtime/ticket': ticketPost })
const KEY = env.CORE_SESSION_KEY as string

describe('the live board (P8)', () => {
  it('gives whoever may view the plan a pass to its room, and nobody else', async () => {
    const planId = await started((await season()).slug)
    const pass = await call(app, 'GET', `/api/programme-planning/plans/${planId}/board/live`, { actor: looker })
    expect(pass.status).toBe(200)
    const { grant } = await pass.json() as { grant: string }
    const ticket = await call(app, 'POST', '/api/core/realtime/ticket', { actor: looker, body: { grant }, headers: { 'idempotency-key': crypto.randomUUID() } })
    const read = await readTicket(KEY, (await ticket.json() as { ticket: string }).ticket, nowMs())
    expect(read?.room).toBe(`programme-planning.plan:${planId}`)
    expect(read?.accountId).toBe(looker.accountId)

    const other = await call(app, 'POST', '/api/core/realtime/ticket', { actor: programmer, body: { grant }, headers: { 'idempotency-key': crypto.randomUUID() } })
    expect(other.status).toBe(403)
    expect((await call(app, 'GET', `/api/programme-planning/plans/${planId}/board/live`, { actor: person([]) })).status).toBe(403)
  })
})
