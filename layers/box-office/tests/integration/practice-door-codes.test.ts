// Practice tickets fail at the real door (PM-11, T-PM-14): a store signs door codes with keys of its
// own, so the real door refuses a practice code online, its offline keys cannot check one, and the
// practice door refuses a code the real theatre signed.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { newId } from '#kit/ids'
import { signing } from '#kit/signing'
import { guardOutsideCalls, setPracticeGate } from '#kit/practice/gate'
import { practiceStore } from '#kit/practice/env'
import { storeDatabase } from '#kit/practice/database'
import { practiceGate } from '../../../core/server/practice/gate'
import start from '../../../core/server/api/core/practice/start.post'
import scan from '../../server/api/box-office/performances/[id]/scan.post'
import printable from '../../server/api/box-office/desk/orders/[id]/tickets.get'
import { DOOR_CODE_PURPOSE, signedPart, TICKET_KIND } from '../../server/tickets'
import { call, env, inContext, person, server } from '../../../../tests/integration/helpers'
import { house, ready } from './stage'

const handle = server({
  'POST /api/core/practice/start': start,
  'POST /api/box-office/performances/:id/scan': scan,
  'GET /api/box-office/desk/orders/:id/tickets': printable,
})
const MARK = { 'proscenium-practice': '1', 'referer': 'http://test/practice/live/door' }
const marked = async (actor: ReturnType<typeof person>, method: string, path: string, body?: unknown) => {
  const response = await call(handle, method, path, { actor, body, headers: { ...MARK, 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as any }
}
const first = async <T>(accountId: string, sql: string, ...params: unknown[]) => (await storeDatabase(practiceStore(env, accountId)).prepare(sql).bind(...params).first<T>())!
const keyOf = (code: string) => code.split('.')[1]!

beforeAll(async () => {
  setPracticeGate(practiceGate)
  guardOutsideCalls()
  await ready()
})
afterAll(() => setPracticeGate(undefined))

describe('door codes stay where they were signed (PM-11, T-PM-14)', () => {
  it('turns a practice ticket away at the real door, online and offline', async () => {
    const seller = person(['core.practice.manage'])
    const started = await call(handle, 'POST', '/api/core/practice/start', { actor: seller, body: { scenario: 'box-office.desk-sale' }, headers: MARK })
    expect(started.status, await started.clone().text()).toBe(200)
    const order = await first<{ id: string }>(seller.accountId!, "SELECT id FROM box_office_orders WHERE state = 'confirmed' ORDER BY reference LIMIT 1")
    const printed = await marked(seller, 'GET', `/api/box-office/desk/orders/${order.id}/tickets`)
    expect(printed.status, JSON.stringify(printed.body)).toBe(200)
    const code = printed.body.tickets.map((t: { doorCode: string | null }) => t.doorCode).find(Boolean) as string
    expect(code).toMatch(new RegExp(`^${TICKET_KIND}\\.`))

    const h = await house(20, { open: true })
    const door = person(['box-office.ticket.admit'])
    const real = await call(handle, 'POST', `/api/box-office/performances/${h.performanceId}/scan`, { actor: door, body: { code } })
    expect(((await real.json()) as any).result).toBe('bad_signature')
    const offline = await inContext(() => signing.publicKeys(DOOR_CODE_PURPOSE))
    expect(offline.map(k => k.keyId)).not.toContain(keyOf(code))
  })

  it('turns a code the real theatre signed away at the practice door', async () => {
    const code = await inContext(async () => {
      const { keyId, signature } = await signing.sign(DOOR_CODE_PURPOSE, id => signedPart(TICKET_KIND, id, 'REALCODE7'))
      return `${signedPart(TICKET_KIND, keyId, 'REALCODE7')}.${signature}`
    })
    const trainee = person(['core.practice.manage'])
    const started = await call(handle, 'POST', '/api/core/practice/start', { actor: trainee, body: { scenario: 'box-office.door-scan' }, headers: MARK })
    const tonight = ((await started.json()) as any).to.split('/').pop()
    const scanned = await marked(trainee, 'POST', `/api/box-office/performances/${tonight}/scan`, { code })
    expect(scanned.status, JSON.stringify(scanned.body)).toBe(200)
    expect(scanned.body.result).toBe('bad_signature')
    const own = await first<{ n: number }>(trainee.accountId!, 'SELECT count(*) AS n FROM core_signing_keys WHERE id = ?', keyOf(code))
    expect(own.n).toBe(0)
  })
})
