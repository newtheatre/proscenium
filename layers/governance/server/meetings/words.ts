// How a meeting reads in a message or a calendar: theatre time, and the place a space or the words.
import { dayInWords, theatreTimeZone } from '#kit'
import { localDateOf, localParts } from '#kit/clock'
import { placeName } from '#modules/core'
import type { MeetingRow } from '../../shared/governance'

const pad = (n: number) => String(n).padStart(2, '0')

/** "1 August 2026 at 19:00", in the theatre's time zone. */
export async function whenInWords(at: number): Promise<string> {
  const zone = await theatreTimeZone()
  const p = localParts(at, zone)
  return `${dayInWords(localDateOf(at, zone))} at ${pad(p.hour)}:${pad(p.minute)}`
}

export async function whereInWords(meeting: Pick<MeetingRow, 'spaceId' | 'place'>): Promise<string | null> {
  return meeting.spaceId ? placeName(meeting.spaceId) : meeting.place
}
