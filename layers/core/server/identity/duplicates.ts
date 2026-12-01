// Merge suggestions (ID-49): which living accounts may be one person, and why. Pure, so the scoring
// is tested without a database. It only suggests; staff decide, on the ordinary merge screen.

export interface Candidate { id: string, name: string | null, preferredName: string | null, phone: string | null, addresses: string[], createdAt: number, claimed: boolean }

export type Reason = 'same-name' | 'similar-name' | 'same-phone' | 'same-address-written-differently' | 'same-address-name' | 'name-in-address' | 'different-phones'
export type Band = 'strong' | 'likely' | 'possible'
export interface Suggestion { keep: string, merge: string, score: number, band: Band, reasons: Reason[] }

// How much each reason counts. A phone or a rewritten address is near proof; a name alone is a hint.
const WEIGHT: Record<Reason, number> = {
  'same-address-written-differently': 70, // not-policy: scoring weight
  'same-phone': 50, // not-policy: scoring weight
  'same-name': 40, // not-policy: scoring weight
  'name-in-address': 40, // not-policy: scoring weight
  'same-address-name': 25, // not-policy: scoring weight
  'similar-name': 20, // not-policy: scoring weight
  'different-phones': -30, // not-policy: scoring weight
}
const SHOWN_FROM = 40 // not-policy: below this a pair is noise
const BANDS: [Band, number][] = [['strong', 70], ['likely', 50], ['possible', SHOWN_FROM]] // not-policy: scoring bands
// A key more accounts share than this identifies nobody (a common name, a box office's own phone).
const CROWD = 12 // not-policy: largest block worth comparing
const MIN_LOCAL = 5 // not-policy: "info" or "jo" names nobody
const MIN_PHONE = 9 // not-policy: shorter strings are not phone numbers
const GENERIC = new Set(['admin', 'office', 'contact', 'hello', 'enquiries', 'bookings', 'tickets', 'noreply', 'theatre', 'student', 'students', 'secretary', 'president', 'treasurer'])

/** Lower case, no accents, letters and spaces only. */
export function nameWords(name: string | null): string[] {
  if (!name) return []
  return name.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z\s'-]/g, ' ').replace(/['-]/g, '').split(/\s+/).filter(Boolean)
}

/** A name as a key that ignores order and case: "Smith, Jane" and "jane smith" agree. Needs two words. */
export function nameKey(name: string | null): string | null {
  const words = nameWords(name)
  return words.length >= 2 ? [...words].sort().join(' ') : null
}

/** Digits only, with a UK +44 turned back into a leading 0. */
export function phoneKey(phone: string | null): string | null {
  if (!phone) return null
  let digits = phone.replace(/\D/g, '')
  if (digits.startsWith('0044')) digits = `0${digits.slice(4)}`
  else if (digits.startsWith('44') && digits.length === 12) digits = `0${digits.slice(2)}` // not-policy: +44 and ten digits
  return digits.length >= MIN_PHONE ? digits : null
}

const GMAIL = new Set(['gmail.com', 'googlemail.com'])

/** The mailbox an address delivers to: no +tag, and for Gmail no dots and one domain. */
export function canonicalAddress(address: string): string {
  const [rawLocal = '', rawDomain = ''] = address.trim().toLowerCase().split('@')
  let local = rawLocal.split('+')[0]!
  let domain = rawDomain
  if (GMAIL.has(domain)) {
    local = local.replace(/\./g, '')
    domain = 'gmail.com'
  }
  return `${local}@${domain}`
}

/** The person-ish part of an address, if it is long enough and not a role mailbox. */
export function addressName(address: string): string | null {
  const local = canonicalAddress(address).split('@')[0]!.replace(/[._-]/g, '')
  return local.length >= MIN_LOCAL && !GENERIC.has(local) ? local : null
}

/** The name written in an address, "jane.smith" or "smith_jane2", as a name key; needs two words. */
export function nameInAddress(address: string): string | null {
  const words = address.trim().toLowerCase().split('@')[0]!.split('+')[0]!.split(/[._-]+/).map(w => w.replace(/\d+/g, '')).filter(w => w.length > 1)
  return words.length >= 2 ? [...words].sort().join(' ') : null
}

/** One letter added, dropped or changed: "Jon" and "John", "Smyth" and "Smith". */
export function withinOneEdit(a: string, b: string): boolean {
  if (a === b) return true
  if (Math.abs(a.length - b.length) > 1) return false
  let i = 0
  while (i < a.length && i < b.length && a[i] === b[i]) i++
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1)
  return a.length > b.length ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1)
}

/** Same surname and the first names agree on the first letter, or differ by one letter. */
function similarNames(a: string[], b: string[]): boolean {
  if (a.length < 2 || b.length < 2) return false
  if (a.at(-1) !== b.at(-1) && !(a[0] === b[0] && withinOneEdit(a.at(-1)!, b.at(-1)!))) return false
  return a[0]![0] === b[0]![0] || withinOneEdit(a[0]!, b[0]!)
}

type Blocks = Map<string, Set<string>>
function block(blocks: Blocks, key: string | null, id: string) {
  if (!key) return
  const ids = blocks.get(key) ?? new Set<string>()
  ids.add(id)
  blocks.set(key, ids)
}

/** One key for a pair, whichever way round it is given. */
export const pairKey = (a: string, b: string) => (a < b ? `${a} ${b}` : `${b} ${a}`)

/** Every pair inside a block small enough to mean something, tagged with the reason the block stands for. */
function pairsOf(blocks: Blocks, reason: Reason, out: Map<string, Set<Reason>>) {
  for (const ids of blocks.values()) {
    if (ids.size < 2 || ids.size > CROWD) continue
    const list = [...ids]
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const key = pairKey(list[i]!, list[j]!)
        const reasons = out.get(key) ?? new Set<Reason>()
        reasons.add(reason)
        out.set(key, reasons)
      }
    }
  }
}

/** The account to keep: the one somebody signs in to, else the older one. */
function keeper(a: Candidate, b: Candidate): [Candidate, Candidate] {
  if (a.claimed !== b.claimed) return a.claimed ? [a, b] : [b, a]
  return a.createdAt <= b.createdAt ? [a, b] : [b, a]
}

function bandOf(score: number): Band | null {
  for (const [band, from] of BANDS) if (score >= from) return band
  return null
}

/** The names of two words or more an account answers to: its name and the name it goes by, with the surname. */
function namesOf(c: Candidate): string[][] {
  const name = nameWords(c.name)
  const out = [name]
  const preferred = nameWords(c.preferredName)
  if (preferred.length === 1 && name.length >= 2) out.push([preferred[0]!, ...name.slice(1)])
  else if (preferred.length >= 2) out.push(preferred)
  return out.filter(n => n.length >= 2)
}

type BlockName = 'name' | 'surname' | 'phone' | 'mailbox' | 'local' | 'written'
const sortedKey = (words: string[]) => [...words].sort().join(' ')

/** Each account filed under every key it has. */
function blocksOf(candidates: readonly Candidate[]): Record<BlockName, Blocks> {
  const blocks: Record<BlockName, Blocks> = { name: new Map(), surname: new Map(), phone: new Map(), mailbox: new Map(), local: new Map(), written: new Map() }
  for (const c of candidates) {
    for (const words of namesOf(c)) {
      block(blocks.name, sortedKey(words), c.id)
      // Near names meet on the surname and first initial, or on the first name and surname initial.
      block(blocks.surname, `${words.at(-1)} ${words[0]![0]}`, c.id)
      block(blocks.surname, `${words[0]}/${words.at(-1)![0]}`, c.id)
      block(blocks.written, sortedKey(words), c.id)
    }
    block(blocks.phone, phoneKey(c.phone), c.id)
    for (const address of c.addresses) {
      block(blocks.mailbox, canonicalAddress(address), c.id)
      block(blocks.local, addressName(address), c.id)
      block(blocks.written, nameInAddress(address), c.id)
    }
  }
  return blocks
}

const REASON_OF: [BlockName, Reason][] = [['name', 'same-name'], ['phone', 'same-phone'], ['mailbox', 'same-address-written-differently'], ['local', 'same-address-name'], ['written', 'name-in-address'], ['surname', 'similar-name']]

/**
 * Pairs that may be one person, most likely first. Candidates are compared only inside a shared key
 * (a name, a surname, a phone, a mailbox), so the work grows with the accounts, not their square.
 */
export function suggestMerges(candidates: readonly Candidate[], dismissed: ReadonlySet<string> = new Set()): Suggestion[] {
  const byId = new Map(candidates.map(c => [c.id, c]))
  const blocks = blocksOf(candidates)
  const found = new Map<string, Set<Reason>>()
  for (const [name, reason] of REASON_OF) pairsOf(blocks[name], reason, found)

  const out: Suggestion[] = []
  for (const [key, raw] of found) {
    if (dismissed.has(key)) continue
    const [a, b] = key.split(' ').map(id => byId.get(id)!) as [Candidate, Candidate]
    const reasons = refine(a, b, raw)
    const score = [...reasons].reduce((n, r) => n + WEIGHT[r], 0)
    const band = bandOf(score)
    if (!band) continue
    const [keep, merge] = keeper(a, b)
    out.push({ keep: keep.id, merge: merge.id, score, band, reasons: [...reasons].sort((x, y) => WEIGHT[y] - WEIGHT[x]) })
  }
  return out.sort((x, y) => y.score - x.score || x.keep.localeCompare(y.keep) || x.merge.localeCompare(y.merge))
}

/** The reasons a block gave, checked against the pair itself: a shared surname is only a reason if the first names agree too. */
function refine(a: Candidate, b: Candidate, raw: Set<Reason>): Set<Reason> {
  const reasons = new Set(raw)
  if (reasons.has('same-name')) reasons.delete('similar-name')
  else if (reasons.has('similar-name') && !namesOf(a).some(x => namesOf(b).some(y => similarNames(x, y)))) reasons.delete('similar-name')
  // An address that spells the other's name says something only where the names themselves do not.
  if (reasons.has('same-name') || reasons.has('similar-name') || (!writtenMatch(a, b) && !writtenMatch(b, a))) reasons.delete('name-in-address')
  if (reasons.has('same-address-written-differently')) reasons.delete('same-address-name')
  const pa = phoneKey(a.phone)
  const pb = phoneKey(b.phone)
  if (pa && pb && pa !== pb) reasons.add('different-phones')
  return reasons
}

function writtenMatch(from: Candidate, to: Candidate): boolean {
  const names = new Set(namesOf(to).map(sortedKey))
  return from.addresses.some((address) => {
    const written = nameInAddress(address)
    return !!written && names.has(written)
  })
}
