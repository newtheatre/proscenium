// The on-sale time (BO-01; part 4, draft to on sale): a performance on sale with a later on-sale time is
// not open online until then and says when it opens; a draft opens by itself at that time once its
// set-up is complete; the desk goes by the state alone.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { setClock } from '#kit'
import { bookingActions } from '#modules/core'
import { inContext, rows } from '../../../../tests/integration/helpers'
import openSales from '../../server/tasks/open-sales'
import { buy, house, ready, req, type House } from './stage'

const DEC_10 = Date.UTC(2026, 11, 10, 12)
const OPENS = Date.UTC(2026, 11, 13, 10)
const runTask = (task: unknown) => inContext(() => (task as () => Promise<void>)(), { kind: 'job' })

async function answer(h: House) {
  const [s] = await rows<{ id: string, production_id: string, starts_at: number, ends_at: number, capacity: number | null }>(
    'SELECT id, production_id, starts_at, ends_at, capacity FROM core_performances WHERE id = ?', h.performanceId)
  const found = await inContext(() => bookingActions([{ id: s!.id, productionId: s!.production_id, startsAt: s!.starts_at, endsAt: s!.ends_at, capacity: s!.capacity, externalBookingUrl: null, productionBookingUrl: null }]))
  return found[h.performanceId]
}

const saleState = async (h: House) => (await rows<{ state: string }>('SELECT state FROM box_office_performance_sales WHERE performance_id = ?', h.performanceId))[0]!.state

describe('the on-sale time (selling C3)', () => {
  beforeAll(async () => {
    setClock(DEC_10)
    await ready()
  })
  afterAll(() => setClock(undefined))

  it('keeps a performance put on sale closed online until its on-sale time, saying when it opens', async () => {
    setClock(DEC_10)
    const h = await house(10)
    expect((await req('PUT', `/api/box-office/performances/${h.performanceId}/sales`, { onSaleAt: OPENS })).status).toBe(200)
    expect(await buy(h, 1)).toMatchObject({ ok: false, code: 'box-office.sales.not-yet' })
    expect(await answer(h)).toEqual({ state: 'not-yet', opensAt: OPENS })
    expect((await req('GET', `/api/box-office/availability/${h.performanceId}`, undefined, null)).body).toMatchObject({ state: 'draft', onSaleAt: OPENS })
    setClock(OPENS)
    expect((await buy(h, 1)).ok).toBe(true)
    expect(await answer(h)).toMatchObject({ state: 'available' })
  })

  it('opens a draft when its time comes, and leaves one still missing prices as a draft', async () => {
    setClock(DEC_10)
    const due = await house(10, { open: false })
    const prices = await req('POST', `/api/box-office/productions/${due.productionId}/prices`, { prices: [{ bandId: due.bandId, ticketTypeId: due.fullId, amountMinor: 1200 }] })
    expect(prices.status, JSON.stringify(prices.body)).toBe(200)
    const unpriced = await house(10, { open: false })
    for (const h of [due, unpriced]) expect((await req('PUT', `/api/box-office/performances/${h.performanceId}/sales`, { onSaleAt: OPENS })).status).toBe(200)

    await runTask(openSales)
    expect([await saleState(due), await saleState(unpriced)]).toEqual(['draft', 'draft'])

    setClock(OPENS + 60_000)
    await runTask(openSales)
    expect([await saleState(due), await saleState(unpriced)]).toEqual(['on_sale', 'draft'])
    expect((await buy(due, 1)).ok).toBe(true)
    const audit = await rows<{ actor: string | null }>(`SELECT actor_account_id AS actor FROM core_audit WHERE record_type = 'core.performance' AND record_id = ?
      AND action = 'state' AND json_extract(detail, '$.to') = 'on_sale'`, due.performanceId)
    expect(audit).toEqual([{ actor: null }])
  })
})
