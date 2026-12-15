// How a meeting reads in a message or a calendar: theatre time, and the place a space or the words.
import { momentInWords } from '#kit'
import { placeName } from '#modules/core'
import type { MeetingRow } from '../../shared/governance'

/** "1 August 2026 at 19:00", in the theatre's time zone. */
export const whenInWords = momentInWords

export async function whereInWords(meeting: Pick<MeetingRow, 'spaceId' | 'place'>): Promise<string | null> {
  return meeting.spaceId ? placeName(meeting.spaceId) : meeting.place
}
