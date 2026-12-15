// A date and time answer is a time on the theatre's clock ("2027-09-01T19:30"), with no zone of its own.
import { parseDateTime } from '@internationalized/date'

/** The instant a date and time answer names in `zone`, or null for anything that is not one. */
export function formsClockInstant(value: string, zone: string): number | null {
  try {
    return parseDateTime(value).toDate(zone).getTime()
  }
  catch {
    return null
  }
}
