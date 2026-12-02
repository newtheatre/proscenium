// Part 4's retention: consent records go communications.consent.record-retention after the
// subscription ends, recipient rows communications.campaigns.recipient-retention after the campaign.
import { beforeAll, describe, expect, it } from 'vitest'
import { createUnit, newId } from '#kit'
import { inContext, rows, setModule } from '../../../../tests/integration/helpers'
import purgeTask from '../../server/tasks/purge-expired'

const DAY = 86_400_000 // not-policy: a day in milliseconds
const now = Date.now()
const ago = (days: number) => now - days * DAY

async function list(): Promise<string> {
  const id = newId('cml')
  await rows('INSERT INTO communications_lists (id, key, name, side, basis, join_mode, created_at, updated_at) VALUES (?, ?, ?, \'audience\', \'consent\', \'open\', ?, ?)', id, `kept-${id.slice(-8).toLowerCase()}`, 'Kept list', now, now)
  return id
}
async function consent(listId: string, email: string, action: string, at: number) {
  await rows('INSERT INTO communications_consent_records (id, list_id, email, side, action, source, created_at) VALUES (?, ?, ?, \'audience\', ?, \'signup\', ?)', newId('ccon'), listId, email, action, at)
}
async function subscription(listId: string, email: string, state: 'subscribed' | 'unsubscribed', at: number) {
  await rows('INSERT INTO communications_subscriptions (id, list_id, email, locale, side, state, source, subscribed_at, unsubscribed_at, created_at, updated_at) VALUES (?, ?, ?, \'en-GB\', \'audience\', ?, \'signup\', ?, ?, ?, ?)',
    newId('csub'), listId, email, state, at, state === 'unsubscribed' ? at : null, at, at)
}
async function campaign(finishedAt: number): Promise<string> {
  const id = newId('cam')
  await rows('INSERT INTO communications_campaigns (id, kind, side, name, reason, subject, body, channels, state, finished_at, result, created_at, updated_at) VALUES (?, \'notice\', \'audience\', \'Sent\', \'change\', \'Changed\', \'Words\', \'["email"]\', \'sent\', ?, \'{}\', ?, ?)', id, finishedAt, finishedAt, finishedAt)
  await rows('INSERT INTO communications_campaign_recipients (id, campaign_id, email, locale, side, state, tranche_no, created_at, updated_at) VALUES (?, ?, ?, \'en-GB\', \'audience\', \'handed\', 1, ?, ?)', newId('crcp'), id, `${id}@example.org`, finishedAt, finishedAt)
  return id
}
const count = async (sql: string, ...params: unknown[]) => (await rows<{ n: number }>(sql, ...params))[0]!.n
const records = (listId: string, email: string) => count('SELECT count(*) AS n FROM communications_consent_records WHERE list_id = ? AND email = ?', listId, email)
const recipients = (campaignId: string) => count('SELECT count(*) AS n FROM communications_campaign_recipients WHERE campaign_id = ?', campaignId)

async function purge() {
  await inContext(async () => {
    const unit = createUnit()
    await purgeTask(unit.view())
    await unit.commit()
  }, { kind: 'job' })
}

beforeAll(async () => {
  await setModule('communications', true)
})

describe('consent records (part 4, retention)', () => {
  it('deletes a subscription\'s records six years after it ended, and keeps those of one still running or ended since', async () => {
    const listId = await list()
    const [gone, recent, still] = ['gone@example.org', 'recent@example.org', 'still@example.org']
    await consent(listId, gone, 'granted', ago(3000))
    await consent(listId, gone, 'withdrawn', ago(2300))
    await subscription(listId, gone, 'unsubscribed', ago(2300))
    await consent(listId, recent, 'granted', ago(3000))
    await consent(listId, recent, 'withdrawn', ago(400))
    await subscription(listId, recent, 'unsubscribed', ago(400))
    await consent(listId, still, 'granted', ago(3000))
    await subscription(listId, still, 'subscribed', ago(3000))
    await purge()
    expect(await records(listId, gone)).toBe(0)
    expect(await records(listId, recent)).toBe(2)
    expect(await records(listId, still)).toBe(1)
  })

  it('keeps the records a merged-away account made while the survivor\'s subscription still runs', async () => {
    const listId = await list()
    const [survivor, merged] = [newId('acc'), newId('acc')]
    for (const id of [survivor, merged])
      await rows('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, \'Merged\', \'self\', ?)', id, ago(3000))
    await rows('UPDATE core_accounts SET merged_into_id = ? WHERE id = ?', survivor, merged)
    await rows('INSERT INTO communications_consent_records (id, list_id, account_id, side, action, source, created_at) VALUES (?, ?, ?, \'audience\', \'granted\', \'account\', ?)', newId('ccon'), listId, merged, ago(3000))
    await rows('INSERT INTO communications_subscriptions (id, list_id, account_id, locale, side, state, source, subscribed_at, created_at, updated_at) VALUES (?, ?, ?, \'en-GB\', \'audience\', \'subscribed\', \'account\', ?, ?, ?)',
      newId('csub'), listId, survivor, ago(3000), ago(3000), ago(3000))
    await purge()
    expect(await count('SELECT count(*) AS n FROM communications_consent_records WHERE list_id = ? AND account_id = ?', listId, merged)).toBe(1)
  })

  it('cannot delete a record younger than the shortest retention, whatever the sweep asks', async () => {
    const listId = await list()
    await consent(listId, 'young@example.org', 'granted', ago(10))
    await expect(rows('DELETE FROM communications_consent_records WHERE list_id = ?', listId)).rejects.toThrow(/append-only/)
  })
})

describe('recipient rows (part 4, retention)', () => {
  it('deletes a finished campaign\'s recipients thirteen months on, and keeps a recent one\'s', async () => {
    const [old, fresh] = [await campaign(ago(500)), await campaign(ago(60))]
    await purge()
    expect(await recipients(old)).toBe(0)
    expect(await recipients(fresh)).toBe(1)
    expect(await count('SELECT count(*) AS n FROM communications_campaigns WHERE id = ?', old)).toBe(1)
  })
})
