// Companies part 13 (CT5 to CT9) through Box office's companies.comp-issuer: a company's ask within its
// allowance for the production is issued at once, beyond it or when the company needs approval it waits,
// the last ticket of an allowance goes to one ask, and the company withdraws or cancels before the start.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, setClock, type UnitView } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { listTerms } from '#modules/core'
import { inContext, person, rows } from '../../../../tests/integration/helpers'
import issuer from '../../server/contributions/companies.comp-issuer/box-office'
import { house, NOV_16, ready, req, type House } from './stage'

const editor = person([])
const approver = person(['box-office.comp.request', 'box-office.comp.approve'])
let reason: string

function commit<T>(fn: (unit: UnitView) => Promise<T>, actor = editor): Promise<T> {
  return inContext(async () => {
    const unit = createUnit()
    const out = await fn(unit.view() as UnitView)
    await unit.commit()
    return out
  }, actor)
}
const set = (key: string, value: unknown) => commit(unit => changeSetting(unit, key as any, value as any, { reason: 'test', confirm: true }), approver)

let n = 0
let k = 0
function company(extra: { allowance?: number, needsApproval?: boolean } = {}) {
  n++
  const companyRef = `cpy_test${n}`
  const ask = (performanceId: string, quantity = 1) => commit(unit => issuer.request(unit, {
    companyRef, companyName: `Courier ${companyRef}`, performanceId, quantity, email: `critic${++k}@example.org`, name: 'Sam Reid',
    reasonTermId: reason, allowance: extra.allowance ?? 2, needsApproval: extra.needsApproval ?? false,
  }))
  return { companyRef, ask }
}
const stateOf = async (id: string) => (await rows<{ state: string, company_name: string }>('SELECT state, company_name FROM box_office_comp_requests WHERE id = ?', id))[0]

beforeAll(async () => {
  setClock(NOV_16)
  resetRateLimits()
  await ready()
  reason = (await inContext(() => listTerms('box-office.comp-reason'))).find(t => t.slug === 'press')!.id
  await set('box-office.comps.needs-approval', true)
  await set('core.site.origin', 'https://theatre.example')
})

describe('a company asks (CT5, CT6)', () => {
  let h: House
  let second: House
  beforeAll(async () => {
    h = await house(20)
    second = await house(20, { of: h })
  })

  it('is issued at once within the allowance for the production, and waits beyond it', async () => {
    const c = company({ allowance: 2 })
    const first = await c.ask(h.performanceId, 1)
    expect(first.issued).toBe(true)
    expect(await stateOf(first.requestId)).toEqual({ state: 'issued', company_name: `Courier ${c.companyRef}` })
    // The allowance is per production, so another performance of it shares the same two.
    const next = await c.ask(second.performanceId, 1)
    expect(next.issued).toBe(true)
    const beyond = await c.ask(h.performanceId, 1)
    expect(beyond.issued).toBe(false)
    expect((await stateOf(beyond.requestId)).state).toBe('requested')

    const listed = await inContext(() => issuer.list(c.companyRef))
    expect(listed.map(a => [a.state, a.forName, a.cancellable]).sort()).toEqual([['issued', 'Sam Reid', true], ['issued', 'Sam Reid', true], ['requested', 'Sam Reid', true]])
    const offers = await inContext(() => issuer.offers(c.companyRef))
    expect(offers.find(o => o.productionId === h.productionId)).toMatchObject({ used: 3, performances: expect.arrayContaining([expect.objectContaining({ id: h.performanceId }), expect.objectContaining({ id: second.performanceId })]) })
  })

  it('waits for an approver when the company needs approval, whatever the allowance', async () => {
    const c = company({ allowance: 5, needsApproval: true })
    const asked = await c.ask(h.performanceId, 1)
    expect(asked.issued).toBe(false)
    const waiting = await req('GET', '/api/box-office/comps', undefined, approver)
    expect(waiting.body.waiting.map((r: { id: string }) => r.id)).toContain(asked.requestId)
    expect((await req('POST', `/api/box-office/comps/${asked.requestId}/approve`, {}, approver)).body.state).toBe('issued')
  })

  it('gives the last ticket of an allowance to one of two asks made at once', async () => {
    const c = company({ allowance: 1 })
    const both = await Promise.allSettled([c.ask(h.performanceId, 1), c.ask(h.performanceId, 1)])
    const issued = both.filter(r => r.status === 'fulfilled' && r.value.issued)
    expect(issued).toHaveLength(1)
    const held = await rows<{ n: number }>('SELECT coalesce(sum(quantity), 0) AS n FROM box_office_comp_requests WHERE company_ref = ? AND state = \'issued\'', c.companyRef)
    expect(held).toEqual([{ n: 1 }])
  })
})

describe('the per-performance limit (CT7)', () => {
  it('makes an ask within the allowance wait rather than fail', async () => {
    const h = await house(20)
    await set('box-office.comps.per-performance', 1)
    try {
      const c = company({ allowance: 4 })
      expect((await c.ask(h.performanceId, 1)).issued).toBe(true)
      const over = await c.ask(h.performanceId, 1)
      expect(over.issued).toBe(false)
    }
    finally {
      await set('box-office.comps.per-performance', null)
    }
  })
})

describe('withdrawing and cancelling (CT9)', () => {
  it('withdraws a waiting ask and cancels issued tickets, which stop counting, until the start', async () => {
    const h = await house(20, { startsAt: NOV_16 + 3 * 86_400_000 })
    const c = company({ allowance: 1 })
    const issued = await c.ask(h.performanceId, 1)
    const waiting = await c.ask(h.performanceId, 1)
    expect(waiting.issued).toBe(false)

    await commit(unit => issuer.cancel(unit, { companyRef: c.companyRef, requestId: waiting.requestId, by: editor.accountId! }))
    expect((await stateOf(waiting.requestId)).state).toBe('withdrawn')
    await commit(unit => issuer.cancel(unit, { companyRef: c.companyRef, requestId: issued.requestId, by: editor.accountId! }))
    expect((await stateOf(issued.requestId)).state).toBe('withdrawn')
    const [order] = await rows<{ state: string }>('SELECT o.state FROM box_office_orders o JOIN box_office_comp_requests r ON r.order_id = o.id WHERE r.id = ?', issued.requestId)
    expect(order!.state).not.toBe('confirmed')
    // Both tickets came back, so the allowance is whole again.
    expect((await c.ask(h.performanceId, 1)).issued).toBe(true)

    const other = company()
    await expect(commit(unit => issuer.cancel(unit, { companyRef: other.companyRef, requestId: issued.requestId, by: null }))).rejects.toMatchObject({ code: 'box-office.comp.not-company' })

    setClock(NOV_16 + 4 * 86_400_000)
    try {
      const latest = (await inContext(() => issuer.list(c.companyRef)))[0]!
      expect(latest.cancellable).toBe(false)
      await expect(commit(unit => issuer.cancel(unit, { companyRef: c.companyRef, requestId: latest.requestId, by: null }))).rejects.toMatchObject({ code: 'box-office.comp.started' })
    }
    finally {
      setClock(NOV_16)
    }
  })
})
