// "Add to calendar": an iCalendar file of one or more events, and saving a file the page made.
export interface CalendarEvent { uid: string, title: string, startsAt: number, endsAt: number, location?: string, description?: string, url?: string }

const icsStamp = (at: number) => new Date(at).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
const icsText = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
const TWO_HOURS = 2 * 3_600_000 // not-policy: the length assumed where no end is known

function eventLines(e: CalendarEvent, stamp: string): string[] {
  return [
    'BEGIN:VEVENT',
    `UID:${e.uid}@proscenium`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${icsStamp(e.startsAt)}`,
    `DTEND:${icsStamp(e.endsAt > e.startsAt ? e.endsAt : e.startsAt + TWO_HOURS)}`,
    `SUMMARY:${icsText(e.title)}`,
    ...(e.location ? [`LOCATION:${icsText(e.location)}`] : []),
    ...(e.description ? [`DESCRIPTION:${icsText(e.description)}`] : []),
    ...(e.url ? [`URL:${e.url}`] : []),
    'END:VEVENT',
  ]
}

/** The text of a .ics file holding the events, named for the module that made it. */
export function calendarFile(events: CalendarEvent[], product: string): string {
  const stamp = icsStamp(Date.now())
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//Proscenium//${product}//EN`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...events.flatMap(e => eventLines(e, stamp)),
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}

/** Saves text the page made as a file, as a download. */
export function saveTextFile(text: string, name: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000) // not-policy: long enough for the download to start
}
