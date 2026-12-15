// C-33: a topic taken daily or weekly holds its email until the digest time in the theatre's zone,
// then one message lists each held one once. The inbox copy arrives at once, as it always does.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, isRefusal, newId, setClock } from '#kit'
import { runJob } from '#kit/jobs'
import { setMailer, type OutgoingEmail } from '../../server/notifications/mailer'
import { notify } from '../../server/services'
import { setTopic, topicsFor } from '../../server/notifications/preferences'
import sendDigests from '../../server/tasks/send-digests'
import { env, inContext, rows, sent } from '../../../../tests/integration/helpers'

// Monday 7 December 2026, in London (GMT, so local time is UTC).
const MON = (hour: number, minute = 0) => Date.UTC(2026, 11, 7, hour, minute)
const DAY = 86_400_000
const mails: OutgoingEmail[] = []

async function setSetting(key: string, value: unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), key, value, { confirm: true })
    await unit.commit()
  })
}

async function account(): Promise<string> {
  const id = newId('acc')
  const emailId = newId('aem')
  await env.DB.batch([
    env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at, audience_email_id) VALUES (?, \'Pat\', \'guest\', ?, ?)').bind(id, Date.now(), emailId),
    env.DB.prepare('INSERT INTO core_account_emails (id, account_id, address, verified_at, added_by, created_at) VALUES (?, ?, ?, ?, \'checkout\', ?)').bind(emailId, id, `${id}@example.org`, Date.now(), Date.now()),
  ])
  return id
}

const prefer = (accountId: string, topic: string, digest: string) => env.DB.prepare(`INSERT INTO core_notification_preferences (account_id, topic_key, channel, side, enabled, digest) VALUES (?, ?, 'email', 'members', 1, ?)
  ON CONFLICT (account_id, topic_key, channel) DO UPDATE SET digest = excluded.digest`).bind(accountId, topic, digest).run()

async function send(typeKey: string, to: string[], variables: Record<string, string>) {
  return inContext(async () => {
    const unit = createUnit()
    const ids = await notify(unit.view(), typeKey, { to, variables })
    await unit.commit()
    return ids
  })
}

const emailOf = async (notificationId: string) => (await rows<{ state: string, rolled_into_id: string | null }>(
  'SELECT state, rolled_into_id FROM core_notification_deliveries WHERE notification_id = ? AND channel = \'email\'', notificationId))[0]!
const inboxOf = async (notificationId: string) => (await rows<{ state: string }>(
  'SELECT state FROM core_notification_deliveries WHERE notification_id = ? AND channel = \'inbox\'', notificationId))[0]!
const digestsFor = (accountId: string) => rows<{ id: string, type_key: string }>('SELECT id, type_key FROM core_notifications WHERE account_id = ? AND type_key LIKE \'core.digest.%\'', accountId)

async function runDigests(at: number) {
  setClock(at)
  await inContext(async () => {
    const unit = createUnit()
    await sendDigests(unit.view(), { dueAt: at })
    await unit.commit()
  }, { kind: 'job' })
}

async function deliver() {
  for (const message of sent.splice(0)) await inContext(() => runJob(message.jobId), { kind: 'job' })
}

beforeAll(async () => {
  for (const [key, value] of Object.entries({ 'core.notifications.sending-domain': 'mail.example.org', 'core.notifications.verified-domain': 'mail.example.org', 'core.site.name': 'The Test Theatre', 'core.locale.time-zone': 'Europe/London' }))
    await setSetting(key, value)
})
beforeEach(() => {
  mails.length = 0
  sent.length = 0
  setMailer(async (email) => {
    mails.push(email)
    return { messageId: `<${newId('msg')}@mail.example.org>` }
  })
  setClock(MON(7))
})
afterEach(() => setMailer())
afterAll(() => setClock(undefined))

describe('holding a message for a digest (C-33)', () => {
  it('holds the email of a digest type for a person who takes the topic daily, and fills the inbox at once', async () => {
    const daily = await account()
    const now = await account()
    await prefer(daily, 'notify.news', 'daily')
    const [held, straight] = await send('notify.news-item', [daily, now], { headline: 'The new season' })
    expect(await emailOf(held!)).toMatchObject({ state: 'held' })
    expect(await inboxOf(held!)).toMatchObject({ state: 'sent' })
    expect(await emailOf(straight!)).toMatchObject({ state: 'queued' })
  })

  it('sends a type that may not join a digest at once, whatever the topic\'s choice', async () => {
    const daily = await account()
    await prefer(daily, 'notify.rota', 'daily')
    const [id] = await send('notify.rota-reminder', [daily], { shift: 'Saturday matinée' })
    expect(await emailOf(id!)).toMatchObject({ state: 'queued' })
  })
})

describe('sending digests (C-33)', () => {
  it('rolls a daily topic\'s held messages into one email at the digest time, each listed once', async () => {
    const daily = await account()
    await prefer(daily, 'notify.news', 'daily')
    const ids = await send('notify.news-item', [daily], { headline: 'The new season' })
    ids.push(...await send('notify.news-item', [daily], { headline: 'Auditions open' }))

    await runDigests(MON(7, 30))
    expect(await digestsFor(daily)).toEqual([])

    await runDigests(MON(8, 5))
    const [digest, ...more] = await digestsFor(daily)
    expect(more).toEqual([])
    expect(digest!.type_key).toBe('core.digest.members')
    for (const id of ids) expect(await emailOf(id)).toEqual({ state: 'sent', rolled_into_id: digest!.id })

    // Other tests' people held messages too; this person's digest is the one addressed to them.
    await deliver()
    const mine = mails.filter(m => m.to === `${daily}@example.org`)
    expect(mine).toHaveLength(1)
    expect(mine[0]!.subject).toContain('The Test Theatre')
    for (const headline of ['News: The new season', 'News: Auditions open']) expect(mine[0]!.text.split(headline)).toHaveLength(2)

    await runDigests(MON(9, 5))
    expect(await digestsFor(daily)).toHaveLength(1)
  })

  it('keeps a weekly topic\'s messages until the digest day', async () => {
    const weekly = await account()
    await prefer(weekly, 'notify.news', 'weekly')
    setClock(MON(10) + DAY)
    const [id] = await send('notify.news-item', [weekly], { headline: 'A late change' })
    await runDigests(MON(8, 5) + 2 * DAY)
    expect(await emailOf(id!)).toMatchObject({ state: 'held' })
    await runDigests(MON(8, 5) + 7 * DAY)
    expect(await emailOf(id!)).toMatchObject({ state: 'sent' })
    expect(await digestsFor(weekly)).toHaveLength(1)
  })

  it('sends what was held on the next run once the person takes the topic as it happens again', async () => {
    const person = await account()
    await prefer(person, 'notify.news', 'daily')
    const [id] = await send('notify.news-item', [person], { headline: 'Box office hours' })
    await prefer(person, 'notify.news', 'immediate')
    await runDigests(MON(7, 10))
    expect(await emailOf(id!)).toMatchObject({ state: 'sent' })
  })
})

describe('choosing a digest (C-33)', () => {
  it('offers a digest only on a topic with a type that may join one, and keeps the choice', async () => {
    const person = await account()
    const topics = await inContext(() => topicsFor(person, true))
    expect(topics.find(t => t.id === 'notify.news')).toMatchObject({ digestible: true, digest: 'immediate' })
    expect(topics.find(t => t.id === 'notify.rota')).toMatchObject({ digestible: false })

    await inContext(async () => {
      const unit = createUnit()
      await setTopic(unit.view(), person, true, 'notify.news', true, 'weekly')
      await unit.commit()
    })
    expect((await inContext(() => topicsFor(person, true))).find(t => t.id === 'notify.news')).toMatchObject({ on: true, digest: 'weekly' })

    const refused = await inContext(async () => {
      try {
        await setTopic(createUnit().view(), person, true, 'notify.rota', true, 'daily')
      }
      catch (error) {
        return error
      }
    })
    expect(isRefusal(refused) && refused.code).toBe('core.notifications.no-digest')
  })
})
