// Keyed digests of addresses (identity part 5): addressDigest normalises as identity does and keys by
// name; verifiedAddressDigests gives the digests of an account's verified addresses only, and none
// for an account merged away, disabled or erased.
import { describe, expect, it } from 'vitest'
import { newId } from '#kit'
import { env, inContext, rows } from '../../../../../tests/integration/helpers'
import { addressDigest, verifiedAddressDigests } from '../../../server/identity/address-digests'

async function account(addresses: { to: string, verified: boolean }[]): Promise<string> {
  const id = newId('acc')
  await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, 'Digest person', 'self', ?)").bind(id, Date.now()).run()
  for (const a of addresses)
    await env.DB.prepare("INSERT INTO core_account_emails (id, account_id, address, verified_at, added_by, created_at) VALUES (?, ?, ?, ?, 'self', ?)").bind(newId('aem'), id, a.to, a.verified ? Date.now() : null, Date.now()).run()
  return id
}

describe('address digests', () => {
  it('give one digest for an address however it is typed, and another under another key name', async () => {
    const [plain, typed, other] = await inContext(() => Promise.all([
      addressDigest('sam@example.org', 'bar.tab-receipt'),
      addressDigest('  Sam@Example.ORG ', 'bar.tab-receipt'),
      addressDigest('sam@example.org', 'membership.list'),
    ]))
    expect(typed).toBe(plain)
    expect(other).not.toBe(plain)
    expect(plain).not.toContain('sam')
  })

  it('match an account\'s verified addresses only', async () => {
    const id = await account([{ to: 'kept@example.org', verified: true }, { to: 'unproven@example.org', verified: false }])
    const digests = await inContext(() => verifiedAddressDigests(id, 'bar.tab-receipt'))
    expect(digests).toEqual([await inContext(() => addressDigest('KEPT@example.org', 'bar.tab-receipt'))])
  })

  it('give nothing for an account merged away, disabled or erased', async () => {
    const survivor = await account([])
    const merged = await account([{ to: 'old@example.org', verified: true }])
    const disabled = await account([{ to: 'off@example.org', verified: true }])
    const erased = await account([{ to: 'gone@example.org', verified: true }])
    await rows('UPDATE core_accounts SET merged_into_id = ? WHERE id = ?', survivor, merged)
    await rows('UPDATE core_accounts SET disabled_at = ? WHERE id = ?', Date.now(), disabled)
    await rows('UPDATE core_accounts SET anonymised_at = ? WHERE id = ?', Date.now(), erased)
    for (const id of [merged, disabled, erased]) expect(await inContext(() => verifiedAddressDigests(id, 'bar.tab-receipt'))).toEqual([])
  })
})
