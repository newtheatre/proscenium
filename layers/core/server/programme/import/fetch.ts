// IM5: a pretalx schedule fetched once, by the server, over HTTPS, with no credentials. A private or
// local address is refused as webhooks' are, and so is a redirect to one.
import { refuse, useSetting } from '#kit'
import { refusedAddress } from '../../webhooks/address'

export const MOST_BYTES = 2 * 1024 * 1024 // not-policy: the specification's ceiling on a programme file
const MOST_REDIRECTS = 3 // not-policy: enough for a host that moves its export
const REFUSED = 'Give the public https address of a pretalx schedule.'

/** The export's address from the event's own: …/<event>/ or …/<event>/schedule/ become …/schedule/export/schedule.json. */
export function scheduleAddress(given: string): string {
  const url = new URL(given.trim())
  if (url.pathname.endsWith('.json')) return url.toString()
  url.pathname = `${url.pathname.replace(/\/+$/, '').replace(/\/schedule(\/.*)?$/, '')}/schedule/export/schedule.json`
  url.search = ''
  return url.toString()
}

function checked(address: string): string {
  const why = refusedAddress(address)
  if (why) refuse('core.import.address-refused', why === 'private' ? 'That address is on a private or local network.' : REFUSED, { status: 422, fields: { url: REFUSED } })
  return address
}

async function limited(response: Response): Promise<Uint8Array> {
  const reader = response.body?.getReader()
  const parts: Uint8Array[] = []
  let size = 0
  for (;;) {
    const read = await reader?.read()
    if (!read || read.done) break
    size += read.value.length
    if (size > MOST_BYTES) {
      await reader!.cancel()
      refuse('core.import.too-large', 'The schedule is larger than 2 MB.', { status: 422 })
    }
    parts.push(read.value)
  }
  const bytes = new Uint8Array(size)
  let at = 0
  for (const part of parts) {
    bytes.set(part, at)
    at += part.length
  }
  return bytes
}

/** The schedule's bytes, following at most a few redirects, each address checked again. */
export async function fetchSchedule(given: string): Promise<{ address: string, bytes: Uint8Array }> {
  let address = checked(scheduleAddress(checked(given)))
  const timeout = await useSetting('core.external.timeout') as number
  for (let hop = 0; hop <= MOST_REDIRECTS; hop++) {
    const response = await fetch(address, { headers: { accept: 'application/json' }, redirect: 'manual', signal: AbortSignal.timeout(timeout * 1000) }) // not-policy: seconds to milliseconds
      .catch(() => refuse('core.import.unreachable', 'The schedule could not be fetched.', { status: 502, remedy: 'Check the address opens in a browser, then try again.' }))
    const next = response.headers.get('location')
    if (response.status >= 300 && response.status < 400 && next) { // not-policy: HTTP's redirects
      address = checked(new URL(next, address).toString())
      continue
    }
    if (!response.ok) refuse('core.import.unreachable', `The schedule answered ${response.status}.`, { status: 502, remedy: 'Check the schedule is public, then try again.' })
    return { address, bytes: await limited(response) }
  }
  return refuse('core.import.unreachable', 'The schedule moved too many times.', { status: 502 })
}
