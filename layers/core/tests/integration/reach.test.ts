// N4: whether an email would reach each account, a record's deliveries counted by state, and
// notifyAddresses, the set form of notifyAddress, with its dedupe and the suppression list.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId } from '#kit'
import { addressHash } from '../../server/notifications/suppression'
import { deliveryCounts, emailReachability, notifyAddresses } from '../../server/services'
import { env, inContext, rows, sent } from '../../../../tests/integration/helpers'

async function account(address: string | null): Promise<string> {
  const id = newId('acc')
  await rows('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, \'Pat\', \'guest\', ?)', id, Date.now())
  if (address) {
    const email = newId('aem')
    await rows('INSERT INTO core_account_emails (id, account_id, address, verified_at, added_by, created_at) VALUES (?, ?, ?, NULL, \'checkout\', ?)', email, id, address, Date.now())
    await rows('UPDATE core_accounts SET audience_email_id = ? WHERE id = ?', email, id)
  }
  return id
}
const suppress = async (address: string) => env.DB.prepare('INSERT INTO core_email_suppressions (address_hash, reason, created_at) VALUES (?, \'hard_bounce\', ?)').bind(await inContext(() => addressHash(address)), Date.now()).run()
const send = (to: { address: string, dedupeKey?: string }[], record: readonly [string, string]) => inContext(async () => {
  const unit = createUnit()
  const out = await notifyAddresses(unit.view(), 'core.erasure-done', { to, variables: {}, record })
  await unit.commit()
  return out
})

beforeAll(async () => {
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.site.name', 'The Test Theatre', { confirm: true })
    await unit.commit()
  })
})

describe('emailReachability', () => {
  it('says why an email would not go: no address, or a suppressed one', async () => {
    const stamp = Date.now()
    const [reached, none, blocked] = [await account(`r${stamp}@example.org`), await account(null), await account(`b${stamp}@example.org`)]
    await suppress(`b${stamp}@example.org`)
    const reach = await inContext(() => emailReachability([reached, none, blocked], 'audience'))
    expect([reach.get(reached), reach.get(none), reach.get(blocked)]).toEqual([null, 'no-address', 'suppressed'])
  })
})

describe('notifyAddresses and deliveryCounts', () => {
  it('writes one notification a set member, skips a suppressed address, and writes nothing twice for a key', async () => {
    const record = ['core.test-record', newId('rec')] as const
    const stamp = Date.now()
    await suppress(`gone${stamp}@example.org`)
    sent.length = 0
    const first = await send([{ address: `one${stamp}@example.org`, dedupeKey: `k1-${stamp}` }, { address: `gone${stamp}@example.org`, dedupeKey: `k2-${stamp}` }], record)
    expect(first.map(r => r.sent)).toEqual([true, true])
    expect(await inContext(() => deliveryCounts(record))).toEqual({ queued: 1, skipped: 1 })
    const again = await send([{ address: `one${stamp}@example.org`, dedupeKey: `k1-${stamp}` }], record)
    expect(again).toEqual([{ sent: false, notificationId: first[0]!.notificationId }])
    expect(await inContext(() => deliveryCounts(record))).toEqual({ queued: 1, skipped: 1 })
    expect(await inContext(() => deliveryCounts(record, 'inbox'))).toEqual({})
  })
})
