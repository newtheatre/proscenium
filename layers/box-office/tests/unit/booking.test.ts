// "Add to calendar" on a booking: an iCalendar file with the performance, its place and the
// reference, its text escaped so a title with commas or semicolons reads as it is.
import { describe, expect, it } from 'vitest'
import { calendarFile } from '../../../core/app/utils/calendar'
import { bookingEvent, checkoutLines, groupedBookingLines } from '../../app/utils/booking'

const bookingCalendar = (...args: Parameters<typeof bookingEvent>) => calendarFile([bookingEvent(...args)], 'Box office')

const show = { title: 'Twelfth Night; or, What You Will', productionSlug: 'twelfth-night', startsAt: Date.UTC(2027, 2, 5, 19, 30), endsAt: Date.UTC(2027, 2, 5, 22, 0), venue: 'Corn Exchange, Main house', venueSlug: 'corn-exchange', address: '1 Market Square, Ely', cancelled: false }

describe('a booking in a calendar', () => {
  it('has the performance, where it is and the reference', () => {
    const file = bookingCalendar(show, 'K7MPQ2XR', 'https://theatre.example/book/order/abc', 'Booking reference K7MPQ2XR.')
    expect(file).toContain('DTSTART:20270305T193000Z\r\n')
    expect(file).toContain('DTEND:20270305T220000Z\r\n')
    expect(file).toContain('SUMMARY:Twelfth Night\\; or\\, What You Will\r\n')
    expect(file).toContain('LOCATION:Corn Exchange\\, Main house\\, 1 Market Square\\, Ely\r\n')
    expect(file).toContain('UID:K7MPQ2XR@proscenium\r\n')
    expect(file.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
  })

  it('lasts two hours where no end is known', () => {
    expect(bookingCalendar({ ...show, endsAt: show.startsAt }, 'R', 'https://theatre.example/', 'x')).toContain('DTEND:20270305T213000Z')
  })

  it('groups the lines by what they are', () => {
    const line = (id: string, band: string | null, amountMinor: number) => ({ id, performanceId: 'p', ticketType: 'Full price', band, amountMinor })
    expect(groupedBookingLines([line('a', null, 0), line('b', null, 0), line('c', 'Wheelchair space', 0)]))
      .toEqual([{ label: 'Full price', count: 2, amountMinor: 0 }, { label: 'Wheelchair space, Full price', count: 1, amountMinor: 0 }])
  })
})

describe('the lines on Check and pay', () => {
  const line = (bandId: string, ticketTypeId: string, amountMinor: number, pass?: string) => ({ bandId, ticketTypeId, amountMinor, ...(pass ? { pass } : {}) })
  const names = new Map([['b1 t1', 'Full price'], ['b1 t2', 'Student']])

  it('keys each row by what it groups, so rows with the same words stay apart', () => {
    const rows = checkoutLines({ lines: [line('b1', 't1', 1500), line('b1', 't1', 1500), line('b1', 't2', 0, 'Full price')], promo: null }, names, [], () => '')
    expect(rows.map(r => r.label)).toEqual(['Full price', 'Full price, Student'])
    const same = checkoutLines({ lines: [line('b1', 't1', 1500), line('b1', 't1', 0, 'Full price')], promo: null }, new Map([['b1 t1', '']]), [{ name: 'Full price', priceName: 'Adult', amountMinor: 4000, fresh: true }], s => s.name)
    expect(same.map(r => r.label)).toEqual(['Full price', '', 'Full price'])
    expect(new Set(same.map(r => r.key)).size).toBe(3)
  })

  it('prices each ticket before the promo code, which has a line of its own', () => {
    const rows = checkoutLines({ lines: [{ ...line('b1', 't1', 1200), listMinor: 1500 }], promo: { code: 'SAVE', savingMinor: 300 } }, names, [], () => '')
    expect(rows).toEqual([{ key: 'b1 t1', label: 'Full price', count: 1, amountMinor: 1500 }])
  })
})
