// "Add to calendar" (kit): one file can hold several events, and a missing place or note leaves no empty line.
import { describe, expect, it } from 'vitest'
import { calendarFile } from '../../app/utils/calendar'

describe('a calendar file', () => {
  it('holds each event once, naming the module that made it', () => {
    const at = Date.UTC(2027, 2, 5, 9)
    const file = calendarFile([{ uid: 'a', title: 'Get-in', startsAt: at, endsAt: at + 3_600_000 }, { uid: 'b', title: 'Show', startsAt: at + 36_000_000, endsAt: at + 43_200_000, location: 'Main house' }], 'Companies')
    expect(file.match(/BEGIN:VEVENT/g)).toHaveLength(2)
    expect(file).toContain('PRODID:-//Proscenium//Companies//EN\r\n')
    expect(file).toContain('LOCATION:Main house\r\n')
    expect(file.split('\r\n').filter(l => l.startsWith('LOCATION:'))).toHaveLength(1)
  })
})
