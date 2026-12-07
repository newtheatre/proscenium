// Times each step of an anonymous booking: bun sim/booktime.ts <performanceId> [email]
import { request } from 'playwright'
import { BASE, accessHeaders } from './lib/env'

const perf = process.argv[2]!
const c = await request.newContext({ baseURL: BASE, ...(process.env.OWNER ? { storageState: 'sim/out/owner-state.json' } : {}), extraHTTPHeaders: { ...accessHeaders(), origin: BASE, accept: 'application/json' }, proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined })
const time = async (label: string, f: () => Promise<any>) => {
  const t = Date.now()
  const r = await f()
  const body = await r.json().catch(() => null)
  console.log(label, r.status(), Date.now() - t, 'ms', r.headers()['server-timing'] ?? '')
  return body
}
const page = await time('page', () => c.get(`/api/box-office/book/performances/${perf}`))
const band = page.bands[0]
const basket = await time('basket', () => c.post('/api/box-office/baskets', { data: { performanceId: perf, lines: [{ bandId: band.bandId, ticketTypeId: band.types[0].ticketTypeId, quantity: 1 }] }, headers: { 'cf-turnstile-response': 'XXXX.DUMMY.TOKEN.XXXX', 'idempotency-key': crypto.randomUUID() } }))
console.log(JSON.stringify(basket).slice(0, 200))
const done = await time('checkout', () => c.post(`/api/box-office/baskets/${basket.orderId}/checkout`, { data: { expectedTotalMinor: basket.totalMinor, email: process.argv[3] ?? 'timing.probe@wsaf-sim.invalid', name: 'Timing probe' }, headers: { 'x-basket-token': basket.token, 'idempotency-key': crypto.randomUUID() } }))
console.log(JSON.stringify(done).slice(0, 200))
