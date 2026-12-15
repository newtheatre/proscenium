// Gathering a claim (C2 to C4, FR-28): rounding down per line, aggregation of small gifts within an
// accounting period to £1,000 rows, HMRC's 1,000 rows, adjustments, and apportioning a difference.
import { describe, expect, it } from 'vitest'
import { adjustments, apportion, gather, type Eligible } from '../../server/claim-lines'
import { scheduleAmount, scheduleCsv, scheduleDate } from '../../server/schedule'

const gift = (i: number, amountMinor: number, period = '2027-07-31'): Eligible => ({ id: `gdn_${String(i).padStart(5, '0')}`, receivedOn: '2026-11-01', amountMinor, declarationId: 'gdc_1', period })

describe('gathering a claim', () => {
  it('rounds each line down to the penny, and the claim is the sum of its lines', () => {
    const { lines } = gather([gift(1, 1001), gift(2, 1003)], 25, false)
    expect(lines.map(l => l.taxMinor)).toEqual([250, 250])
  })

  it('puts gifts of £20 or less in rows of up to £1,000, never across an accounting period', () => {
    const small = Array.from({ length: 60 }, (_, i) => gift(i, 2000))
    const { lines, rows } = gather([...small, gift(99, 2000, '2026-07-31'), gift(100, 2001)], 25, true)
    expect(rows).toBe(4)
    expect(lines.filter(l => l.aggregate === 1)).toHaveLength(50)
    expect(lines.filter(l => l.aggregate === 2)).toHaveLength(10)
    expect(lines.find(l => l.donationId === 'gdn_00099')!.aggregate).toBe(3)
    expect(lines.find(l => l.donationId === 'gdn_00100')!.aggregate).toBeNull()
    expect(gather(small, 25, false).rows).toBe(60)
  })

  it('stops at 1,000 rows; the rest wait for the next claim', () => {
    const many = Array.from({ length: 1250 }, (_, i) => gift(i, 5000))
    const { lines, rows } = gather(many, 25, true)
    expect(rows).toBe(1000)
    expect(lines).toHaveLength(1000)
  })

  it('adjusts a refunded gift by what the refund took off, at the rate it was claimed at', () => {
    expect(adjustments([{ id: 'gdn_1', nowMinor: 600, claimedMinor: 1000, claimedTaxMinor: 250, ratePercent: 25, declarationId: 'gdc_1' }]))
      .toEqual([{ donationId: 'gdn_1', kind: 'adjustment', amountMinor: -400, taxMinor: -100, aggregate: null, declarationId: 'gdc_1' }])
  })

  it('apportions a difference by weight, the parts summing to it', () => {
    expect(apportion(100, [{ key: 'a', weight: 1 }, { key: 'b', weight: 2 }])).toEqual([{ key: 'a', amountMinor: 33 }, { key: 'b', amountMinor: 67 }])
    expect(apportion(-5, [{ key: 'a', weight: 1 }, { key: 'b', weight: 1 }]).reduce((s, p) => s + p.amountMinor, 0)).toBe(-5)
  })
})

describe('the schedule', () => {
  it('writes HMRC formats: dd/mm/yy, two decimals, no pound sign, an aggregated row without a donor', () => {
    expect(scheduleDate('2026-04-06')).toBe('06/04/26')
    expect(scheduleAmount(100005)).toBe('1000.05')
    const csv = scheduleCsv({
      rows: [
        { row: 1, donationId: 'gdn_1', title: 'Dr', firstName: 'Ada', lastName: '=Lovelace', house: '12', postcode: 'NG7 2RD', aggregated: false, gifts: 1, date: '2026-11-01', amountMinor: 2500 },
        { row: 2, donationId: null, title: null, firstName: null, lastName: null, house: null, postcode: null, aggregated: true, gifts: 3, date: '2026-11-02', amountMinor: 4500 },
      ],
      earliest: '2026-11-01',
      adjustment: { count: 0, taxMinor: 0 },
    })
    expect(csv.split('\r\n')).toEqual([
      'Title,First name or initial,Last name,House name or number,Postcode,Aggregated donations,Sponsored event,Donation date,Amount',
      'Dr,Ada,\'=Lovelace,12,NG7 2RD,,,01/11/26,25.00',
      ',,,,,Aggregated donations,,02/11/26,45.00',
      '',
    ])
  })
})
