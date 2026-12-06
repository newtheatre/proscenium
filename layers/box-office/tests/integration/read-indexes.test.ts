// The busiest box office reads go through an index: prices by band (append-only, so a scan grows for
// ever) and passes sold by pass price (counted on the public booking page).
import { beforeAll, expect, it } from 'vitest'
import { setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { call, server, setModule } from '../../../../tests/integration/helpers'
import { plansOf, tally } from '../../../../tests/integration/queries'
import whatsOn from '../../../public-site/server/api/public-site/productions/index.get'
import { house, NOV_16, publish, ready, req } from './stage'

const site = server({ 'GET /api/public-site/productions': whatsOn })

beforeAll(async () => {
  setClock(NOV_16)
  resetRateLimits()
  await ready()
  await setModule('public-site', true)
})

it('reads prices through their band and passes sold through their price', async () => {
  const h = await house(20, { startsAt: Date.UTC(2027, 0, 9, 19, 30) })
  expect((await publish(h)).status).toBe(200)

  const listing = await tally(() => call(site, 'GET', '/api/public-site/productions'))
  expect(listing.result.status).toBe(200)
  const prices = await plansOf(listing.tally)
  expect(prices.some(step => step.includes('box_office_prices_band'))).toBe(true)
  expect(prices.filter(step => step.includes('AUTOMATIC'))).toEqual([])

  const page = await tally(() => req('GET', `/api/box-office/book/performances/${h.performanceId}`, undefined, null))
  expect(page.result.status, JSON.stringify(page.result.body)).toBe(200)
  expect((await plansOf(page.tally)).some(step => step.includes('box_office_passes_price'))).toBe(true)
})
