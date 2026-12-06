// The desk's list of performances to sell reads each kind of thing once, however many performances
// are on sale, so a full season stays one handful of statements (optimisation pass, lane B).
import { beforeAll, expect, it } from 'vitest'
import { setClock } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { person } from '../../../../tests/integration/helpers'
import { tally } from '../../../../tests/integration/queries'
import { house, NOV_16, ready, req } from './stage'

const seller = person(['box-office.order.view'])

async function measured() {
  resetRateLimits()
  const { result, tally: counted } = await tally(() => req('GET', '/api/box-office/desk/performances', undefined, seller))
  expect(result.status, JSON.stringify(result.body)).toBe(200)
  return { body: result.body, statements: counted.statements }
}

beforeAll(async () => {
  setClock(NOV_16)
  resetRateLimits()
  await ready()
})

it('sends the same statements for one performance on sale as for five', async () => {
  const first = await house(20, { startsAt: NOV_16 + 2 * 86_400_000 })
  const one = await measured()
  for (let i = 3; i < 7; i++) await house(20, { startsAt: NOV_16 + i * 86_400_000, of: i % 2 ? first : undefined })
  const five = await measured()
  expect(five.body.performances.length).toBe(one.body.performances.length + 4)
  expect(five.body.performances.find((p: { performanceId: string }) => p.performanceId === first.performanceId)).toEqual(one.body.performances.find((p: { performanceId: string }) => p.performanceId === first.performanceId))
  expect(five.statements).toBe(one.statements)
})
