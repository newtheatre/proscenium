// Reading a calendar address (I1, I5). A read changes nothing at the other end, so it needs no
// attempt and outcome of its own: a failure is counted on the connection instead (I5).
import { refusedAddress } from '#modules/core'

const FETCH_SECONDS = 15 // not-policy: the outside call's timeout (part 4)
const BYTES_MAX = 5_000_000 // not-policy: a calendar file larger than this is refused rather than parsed
const MOST_REDIRECTS = 3 // not-policy: enough for a host that moves its feed

/** A redirect to an address no calendar may have (C-49): told apart so connecting can say so. */
export class CalendarAddressRefused extends Error {}

/** The body as text, stopping as soon as it passes BYTES_MAX rather than after reading it all. */
async function limitedText(response: Response): Promise<string> {
  const reader = response.body?.getReader()
  if (!reader) return ''
  const decoder = new TextDecoder()
  let size = 0
  let text = ''
  for (let read = await reader.read(); !read.done; read = await reader.read()) {
    size += read.value.length
    if (size > BYTES_MAX) {
      await reader.cancel()
      throw new Error('too large')
    }
    text += decoder.decode(read.value, { stream: true })
  }
  return text + decoder.decode()
}

/** The calendar file at an address, each redirect checked again; throws when it does not answer, or answers too much. */
export async function fetchCalendar(url: string): Promise<string> {
  let address = url
  for (let hop = 0; hop <= MOST_REDIRECTS; hop++) {
    const response = await fetch(address, { headers: { accept: 'text/calendar' }, redirect: 'manual', signal: AbortSignal.timeout(FETCH_SECONDS * 1000) }) // not-policy: seconds to milliseconds
    const next = response.headers.get('location')
    if (response.status >= 300 && response.status < 400 && next) { // not-policy: HTTP's redirects
      address = new URL(next, address).toString()
      if (refusedAddress(address)) throw new CalendarAddressRefused('redirected to a refused address')
      continue
    }
    if (!response.ok) throw new Error(`answered ${response.status}`)
    return limitedText(response)
  }
  throw new Error('too many redirects')
}
