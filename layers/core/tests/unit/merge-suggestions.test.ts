// Merge suggestions (ID-49): which accounts may be one person, how sure, and why. No database.
import { describe, expect, it } from 'vitest'
import { addressName, canonicalAddress, nameInAddress, nameKey, pairKey, phoneKey, suggestMerges, withinOneEdit, type Candidate } from '../../server/identity/duplicates'

let n = 0
function person(over: Partial<Candidate> = {}): Candidate {
  n++
  return { id: `acc_${String(n).padStart(3, '0')}`, name: null, preferredName: null, phone: null, addresses: [], createdAt: n, claimed: false, ...over }
}

describe('keys', () => {
  it('reads a name in any order, case or accent', () => {
    expect(nameKey('Zoë  Smith')).toBe(nameKey('smith, zoe'))
    expect(nameKey('Cher')).toBeNull()
  })
  it('reads a UK phone number however it is written', () => {
    expect(phoneKey('+44 7700 900123')).toBe('07700900123')
    expect(phoneKey('0044 7700 900123')).toBe('07700900123')
    expect(phoneKey('07700 900 123')).toBe('07700900123')
    expect(phoneKey('123')).toBeNull()
  })
  it('finds the inbox behind an address', () => {
    expect(canonicalAddress('Jane.Smith+tickets@googlemail.com')).toBe('janesmith@gmail.com')
    expect(canonicalAddress('jane.smith+x@example.org')).toBe('jane.smith@example.org')
  })
  it('ignores short and role mailboxes as names', () => {
    expect(addressName('jo@example.org')).toBeNull()
    expect(addressName('info.desk@example.org')).toBe('infodesk')
    expect(addressName('bookings@example.org')).toBeNull()
  })
  it('reads a name written into an address', () => {
    expect(nameInAddress('jane.smith92@example.org')).toBe('jane smith')
    expect(nameInAddress('jsmith@example.org')).toBeNull()
  })
  it('allows one letter different', () => {
    expect(withinOneEdit('jon', 'john')).toBe(true)
    expect(withinOneEdit('smyth', 'smith')).toBe(true)
    expect(withinOneEdit('jane', 'jean')).toBe(false)
  })
})

describe('suggestMerges', () => {
  it('suggests the same phone and name as very likely, keeping the account somebody signs in to', () => {
    const guest = person({ name: 'Jane Smith', phone: '07700 900123' })
    const claimed = person({ name: 'jane smith', phone: '+447700900123', claimed: true })
    const [s] = suggestMerges([guest, claimed])
    expect(s).toMatchObject({ keep: claimed.id, merge: guest.id, band: 'strong', reasons: ['same-phone', 'same-name'] })
  })

  it('keeps the older account when neither or both have signed in', () => {
    const older = person({ name: 'Ann Lee' })
    const newer = person({ name: 'Ann Lee' })
    expect(suggestMerges([newer, older])[0]).toMatchObject({ keep: older.id, merge: newer.id, band: 'possible' })
  })

  it('treats one Gmail inbox written two ways as very likely', () => {
    const a = person({ addresses: ['jane.smith@gmail.com'] })
    const b = person({ addresses: ['janesmith+shows@googlemail.com'] })
    expect(suggestMerges([a, b])[0]).toMatchObject({ band: 'strong', reasons: ['same-address-written-differently'] })
  })

  it('counts against two different phone numbers', () => {
    const a = person({ name: 'Sam Jones', phone: '07700900001' })
    const b = person({ name: 'Sam Jones', phone: '07700900002' })
    expect(suggestMerges([a, b])).toEqual([])
  })

  it('finds a near name only alongside something else', () => {
    const a = person({ name: 'Jon Smith', addresses: ['jonsmith@example.org'] })
    const b = person({ name: 'John Smith', addresses: ['jonsmith@example.com'] })
    const c = person({ name: 'Jonathan Brown' })
    const found = suggestMerges([a, b, c])
    expect(found).toHaveLength(1)
    expect(found[0]!.reasons).toEqual(['same-address-name', 'similar-name'])
    expect(suggestMerges([person({ name: 'Jon Smith' }), person({ name: 'John Smith' })])).toEqual([])
  })

  it('links a nameless account to the person its address names', () => {
    const named = person({ name: 'Priya Patel', claimed: true })
    const guest = person({ addresses: ['priya.patel@example.org'] })
    expect(suggestMerges([named, guest])[0]).toMatchObject({ keep: named.id, merge: guest.id, reasons: ['name-in-address'] })
  })

  it('uses the name somebody goes by', () => {
    const a = person({ name: 'Elizabeth Taylor', preferredName: 'Liz', phone: '07700900321' })
    const b = person({ name: 'Liz Taylor', phone: '07700 900321' })
    expect(suggestMerges([a, b])[0]!.reasons).toEqual(['same-phone', 'same-name'])
  })

  it('ignores a key shared by a crowd, such as the box office phone', () => {
    const crowd = Array.from({ length: 20 }, (_, i) => person({ name: `Guest ${String.fromCharCode(97 + i)}x${i}`, phone: '0115 846 7000' }))
    expect(suggestMerges(crowd)).toEqual([])
  })

  it('leaves out a pair staff said is two people', () => {
    const a = person({ name: 'Ann Lee', phone: '07700900999' })
    const b = person({ name: 'Ann Lee', phone: '07700900999' })
    expect(suggestMerges([a, b], new Set([pairKey(b.id, a.id)]))).toEqual([])
  })

  it('puts the most likely first', () => {
    const weak = [person({ name: 'Kit Marlowe' }), person({ name: 'Kit Marlowe' })]
    const strong = [person({ name: 'Ben Jonson', phone: '07700900555' }), person({ name: 'Ben Jonson', phone: '07700900555' })]
    expect(suggestMerges([...weak, ...strong]).map(s => s.band)).toEqual(['strong', 'possible'])
  })
})
