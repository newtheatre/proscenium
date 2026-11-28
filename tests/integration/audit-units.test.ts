// U10: every unit of work that writes a tracked table leaves a unit record, written by the kit at
// commit in the same batch; the kit's own bookkeeping leaves none, and a job traces back to its cause.
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { sql } from 'drizzle-orm'
import { createUnit, newId } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import sell from '../fixtures/modules/seats/server/api/seats/[id]/sell.post'
import { call, deliver, inContext, performance, person, rows, sent, server } from './helpers'

const handle = server({ 'POST /api/seats/:id/sell': sell })

interface UnitRecord { unit_id: string, actor_account_id: string | null, actor_kind: string, source_kind: string, source: string | null, module_id: string | null, ability: string | null, allowed_by: string | null, writes: string, origin_unit_id: string | null }
const record = async (unitId: string) => (await rows<UnitRecord>('SELECT * FROM core_audit_units WHERE unit_id = ?', unitId))[0]

beforeEach(() => {
  sent.length = 0
})
afterEach(() => resetRateLimits())

describe('the unit record (U10)', () => {
  it('records a route\'s change: who, which route, under what ability, and the tables it wrote', async () => {
    const id = await performance()
    const seller = person(['seats.orders.sell'])
    const response = await call(handle, 'POST', `/api/seats/${id}/sell`, { actor: seller, body: { quantity: 1 }, headers: { 'idempotency-key': crypto.randomUUID() } })
    expect(response.status).toBe(200)
    const [{ unit_id: unitId }] = await rows<{ unit_id: string }>('SELECT unit_id FROM core_audit WHERE record_id = ?', id) as [{ unit_id: string }]
    const found = await record(unitId)
    expect(found).toMatchObject({ actor_account_id: seller.accountId, actor_kind: 'person', source_kind: 'route', source: 'POST /api/seats/:id/sell', module_id: 'seats', ability: 'seats.orders.sell', allowed_by: 'role' })
    // The event, its listener jobs and the idempotency record are bookkeeping, so they are not listed.
    expect(JSON.parse(found!.writes)).toEqual({ seats_ledger: 'i', seats_performances: 'u' })
  })

  it('writes nothing when the unit is refused', async () => {
    const id = await performance(1)
    const before = await rows('SELECT unit_id FROM core_audit_units')
    const result = inContext(async () => {
      const unit = createUnit()
      unit.add(sql`INSERT INTO seats_ledger (id, performance_id, quantity, buyer_id, created_at) VALUES (${newId('sl')}, ${id}, 1, 'acc_x', ${Date.now()})`)
      unit.add(sql`UPDATE seats_performances SET sold = 5 WHERE id = 'sp_missing'`).expect(1)
      return unit.commit()
    })
    await expect(result).rejects.toMatchObject({ status: 409 })
    expect(await rows('SELECT unit_id FROM core_audit_units')).toHaveLength(before.length)
  })

  it('leaves no record for a unit that writes only the kit\'s bookkeeping', async () => {
    const committed = await inContext(async () => {
      const unit = createUnit()
      unit.enqueue('seats.send-link', { title: 'Bookkeeping only' })
      return unit.commit()
    })
    expect(await record(committed.unitId)).toBeUndefined()
  })

  it('traces a job\'s change back to the unit that queued it', async () => {
    const queued = await inContext(async () => {
      const unit = createUnit()
      unit.add(sql`UPDATE seats_performances SET sold = sold WHERE id = 'sp_none'`)
      unit.enqueue('seats.wait-a-while', { deferTimes: 0, title: `Traced ${newId('sp')}` })
      return unit.commit()
    })
    expect(await deliver()).toEqual(['done'])
    const [job] = await rows<{ unit_id: string }>("SELECT unit_id FROM core_audit_units WHERE origin_unit_id = ? AND source_kind = 'job'", queued.unitId)
    expect(await record(job!.unit_id)).toMatchObject({ actor_kind: 'job', source: 'seats.wait-a-while', module_id: 'seats', origin_unit_id: queued.unitId })
    expect(JSON.parse((await record(job!.unit_id))!.writes)).toEqual({ seats_performances: 'i' })
  })

  it('is append-only', async () => {
    const committed = await inContext(async () => {
      const unit = createUnit()
      unit.add(sql`UPDATE seats_performances SET sold = sold WHERE id = 'sp_none'`)
      return unit.commit()
    })
    await expect(rows('DELETE FROM core_audit_units WHERE unit_id = ?', committed.unitId)).rejects.toThrow(/append-only: core_audit_units/)
    await expect(rows("UPDATE core_audit_units SET source = 'x' WHERE unit_id = ?", committed.unitId)).rejects.toThrow(/append-only: core_audit_units/)
  })
})
