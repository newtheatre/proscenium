// A session's start in the words a notice uses ("Tuesday 1 December at 19:00"), in the theatre's time zone.
import { theatreTimeZone } from '#kit'

export const whenOf = async (session: { startsAt: number }) => {
  return new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: await theatreTimeZone() }).format(session.startsAt)
}
