// The exchange the till is sent from a booking's page, read from the address.
import { describe, expect, it } from 'vitest'
import { readTillExchange } from '../../app/utils/tillExchange'

const exchange = { orderId: 'ord_1', reference: 'ABCD2345', performanceId: 'perf_1', lines: [{ lineId: 'l1', bandId: 'b1', ticketTypeId: 'tt1' }], expectedDifferenceMinor: 300 }

describe('readTillExchange', () => {
  it('reads an exchange sent as JSON', () => {
    expect(readTillExchange(JSON.stringify(exchange))).toEqual(exchange)
  })

  it('reads anything else as no exchange', () => {
    expect(readTillExchange(undefined)).toBeNull()
    expect(readTillExchange(['a'])).toBeNull()
    expect(readTillExchange('not json')).toBeNull()
    expect(readTillExchange('null')).toBeNull()
    expect(readTillExchange(JSON.stringify({ ...exchange, orderId: 3 }))).toBeNull()
    expect(readTillExchange(JSON.stringify({ ...exchange, lines: 'l1' }))).toBeNull()
    expect(readTillExchange(JSON.stringify({ ...exchange, expectedDifferenceMinor: 2.5 }))).toBeNull()
  })
})
