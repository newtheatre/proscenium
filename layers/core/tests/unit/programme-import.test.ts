// C-63: reading a programme spreadsheet or a pretalx schedule. IM4: times are the theatre's, a
// pretalx time with an offset is one instant, and a time in the spring gap is refused by row.
import { describe, expect, it } from 'vitest'
import { readCsv } from '../../server/programme/import/table'
import { placeLocal, readDate, readPretalx, readSheet, readTime } from '../../server/programme/import/sources'

const LONDON = 'Europe/London'

describe('reading a CSV', () => {
  it('reads quoted fields, doubled quotes, line breaks inside quotes and blank lines', () => {
    expect(readCsv('Title,Room\r\n"Hamlet, Prince",Studio\n\n"A ""quoted"" show","Main\nHouse"\n')).toEqual([
      ['Title', 'Room'], ['Hamlet, Prince', 'Studio'], ['A "quoted" show', 'Main\nHouse'],
    ])
  })
  it('takes tabs where the first line has no comma', () => {
    expect(readCsv('Title\tRoom\nHamlet\tStudio')).toEqual([['Title', 'Room'], ['Hamlet', 'Studio']])
  })
})

describe('import-nonexistent-local-time', () => {
  it('refuses a time in the spring gap by row, and places the rest in the theatre\'s zone', () => {
    expect(placeLocal('2027-03-28', '01:30', LONDON)).toBe('no-such-time')
    expect(placeLocal('2027-03-28', '02:30', LONDON)).toBe(Date.parse('2027-03-28T01:30:00Z'))
    const { items, refused } = readSheet([
      ['Title', 'Date', 'Start', 'End', 'Room'],
      ['Night owls', '28/03/2027', '01:30', '01:50', 'Studio'],
      ['Summer show', '2027-07-01', '7:30pm', '22:00', 'Studio'],
    ], LONDON, 'imp_test')
    expect(refused).toEqual([{ line: 2, reason: 'no-such-time' }])
    expect(items).toHaveLength(1)
    expect(items[0]).toMatchObject({ line: 3, startsAt: Date.parse('2027-07-01T18:30:00Z'), endsAt: Date.parse('2027-07-01T21:00:00Z'), room: 'Studio' })
  })
})

describe('reading a spreadsheet', () => {
  it('reads dates and times as people and spreadsheets write them', () => {
    expect(readDate('14/03/2027')).toBe('2027-03-14')
    expect(readDate('2027-03-14')).toBe('2027-03-14')
    expect(readDate('46460')).toBe('2027-03-14')
    expect(readDate('31/02/2027')).toBeNull()
    expect(readTime('19:30')).toBe('19:30')
    expect(readTime('7.30pm')).toBe('19:30')
    expect(readTime('12am')).toBe('00:00')
    expect(readTime('0.8125')).toBe('19:30')
    expect(readTime('25:00')).toBeNull()
  })

  it('makes one production of rows with the same title, an end after midnight the next day, and refuses what it cannot read', () => {
    const { items, refused } = readSheet([
      ['Show', 'Day', 'From', 'Until', 'Space', 'Type', 'Track', 'Summary'],
      ['Hamlet', '2027-05-01', '19:30', '22:00', 'Main House', 'Play', 'Shakespeare', 'A Dane.'],
      ['hamlet ', '2027-05-02', '19:30', '22:00', 'Main House', 'Play', '', ''],
      ['Late show', '2027-05-02', '23:00', '00:30', 'Studio', '', '', ''],
      ['', '2027-05-02', '19:30', '22:00', 'Studio', '', '', ''],
      ['No date', 'soon', '19:30', '22:00', 'Studio', '', '', ''],
      ['Hamlet', '2027-05-01', '19:30', '22:00', 'Main House', '', '', ''],
    ], LONDON, 'imp_x')
    expect(items.map(i => i.productionRef)).toEqual(['import:imp_x:hamlet', 'import:imp_x:hamlet', 'import:imp_x:late show'])
    expect(items[2]!.endsAt - items[2]!.startsAt).toBe(90 * 60_000)
    expect(items[0]).toMatchObject({ category: 'Play', track: 'Shakespeare', summary: 'A Dane.' })
    expect(refused).toEqual([{ line: 5, reason: 'no-title' }, { line: 6, reason: 'bad-date' }, { line: 7, reason: 'repeated' }])
  })
})

describe('a festival\'s own spreadsheet and schedule', () => {
  it('reads a Venue column as the room and a duration in minutes where there is no end', () => {
    const { items, refused } = readSheet([
      ['reference', 'title', 'venue', 'date', 'starts', 'duration_minutes'],
      ['A1', 'Kathak solo', 'Main Stage', '2027-06-12', '19:50', '8'],
      ['A2', 'Playathon', 'Main Stage', '2027-06-12', '10:00', '480'],
      ['A3', 'No length', 'Main Stage', '2027-06-12', '11:00', ''],
    ], LONDON, 'imp_d')
    expect(items.map(i => [i.room, (i.endsAt - i.startsAt) / 60_000])).toEqual([['Main Stage', 8], ['Main Stage', 480]])
    expect(refused).toEqual([{ line: 4, reason: 'bad-time' }])
  })

  it('takes a duration written as hours and minutes, and prefers an end where both are given', () => {
    const { items } = readSheet([
      ['Title', 'Date', 'Start', 'End', 'Duration', 'Room'],
      ['Long', '2027-06-12', '10:00', '', '1:30', 'Studio'],
      ['Ended', '2027-06-12', '12:00', '13:00', '15', 'Studio'],
    ], LONDON, 'imp_e')
    expect(items.map(i => (i.endsAt - i.startsAt) / 60_000)).toEqual([90, 60])
  })

  it('reads a pretalx duration that carries seconds', () => {
    const json = { schedule: { conference: { acronym: 'fest27', days: [{ rooms: { 'Hall A': [
      { code: 'SECS01', title: 'Workshop', date: '2027-06-01T12:00:00+01:00', duration: '01:30:00', room: 'Hall A' },
    ] } }] } } }
    const { items, refused } = readPretalx(json)
    expect(refused).toEqual([])
    expect(items[0]!.endsAt - items[0]!.startsAt).toBe(90 * 60_000)
  })
})

describe('reading a pretalx schedule', () => {
  it('reads each session as one production with one date, with its speakers\' public names and nothing else', () => {
    const json = { schedule: { conference: { acronym: 'fest27', days: [{ rooms: { 'Hall A': [
      { code: 'ABC123', title: 'Opening', date: '2027-06-01T10:00:00+01:00', duration: '01:15', room: 'Hall A', type: 'Talk', track: 'Main', abstract: 'Hello.', persons: [{ public_name: 'Ada Lovelace', email: 'ada@example.org' }] },
      { code: 'NOROOM', title: 'Lost', date: '2027-06-01T12:00:00+01:00', duration: '00:30', room: '' },
      { code: 'NOZONE', title: 'Floating', date: '2027-06-01T12:00:00', duration: '00:30', room: 'Hall A' },
    ] } }] } } }
    const { event, items, refused } = readPretalx(json)
    expect(event).toBe('fest27')
    expect(items).toEqual([expect.objectContaining({
      productionRef: 'pretalx:fest27:ABC123', performanceRef: 'pretalx:fest27:ABC123', title: 'Opening', room: 'Hall A',
      startsAt: Date.parse('2027-06-01T09:00:00Z'), endsAt: Date.parse('2027-06-01T10:15:00Z'), category: 'Talk', track: 'Main', summary: 'Hello.', people: ['Ada Lovelace'],
    })])
    expect(JSON.stringify(items)).not.toContain('ada@example.org')
    expect(refused).toEqual([{ line: 2, reason: 'no-room' }, { line: 3, reason: 'bad-date' }])
  })
  it('leaves out a session with no date as not scheduled, rather than refusing it (R1)', () => {
    const json = { schedule: { conference: { acronym: 'wsaf', days: [{ rooms: { Gallery: [
      { code: 'ART1', title: 'Displayed piece', date: null, duration: null, room: null },
      { code: 'ART2', title: 'Another piece', duration: '00:00' },
      { code: 'TALK', title: 'Talk', date: '2027-06-01T10:00:00+01:00', duration: '00:45', room: 'Gallery' },
      { code: 'BAD', title: 'Bad date', date: 'soon', duration: '00:45', room: 'Gallery' },
    ] } }] } } }
    const { items, refused, unscheduled } = readPretalx(json)
    expect(items.map(i => i.title)).toEqual(['Talk'])
    expect(unscheduled).toBe(2)
    expect(refused).toEqual([{ line: 4, reason: 'bad-date' }])
  })
  it('takes a session\'s track as its category when the schedule has no submission types', () => {
    const json = { schedule: { conference: { acronym: 'wsaf', days: [{ rooms: { Stage: [
      { code: 'GIG', title: 'Gig', date: '2027-06-01T18:00:00+01:00', duration: '00:30', room: 'Stage', type: '', track: 'Music' },
      { code: 'TALK', title: 'Talk', date: '2027-06-01T19:00:00+01:00', duration: '00:30', room: 'Stage', type: 'Talk', track: 'Music' },
    ] } }] } } }
    expect(readPretalx(json).items.map(i => [i.category, i.track])).toEqual([['Music', 'Music'], ['Talk', 'Music']])
  })
  it('refuses something that is not a schedule', () => {
    expect(() => readPretalx({ hello: 'world' })).toThrow()
  })
})
