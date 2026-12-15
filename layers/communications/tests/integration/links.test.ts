// COM-03, COM-04, COM-07, COM-09 and the daily purge: signing up without an account, the confirm link,
// the manage link and its buttons, the preferences link, and sign-ups never confirmed being forgotten.
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createUnit, newId } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { call, deliver, inContext, owner, rows, saveKey, sent, server, setModule } from '../../../../tests/integration/helpers'
import { clearSetting, setSetting } from '../../../core/tests/integration/identity/helpers'
import { setMailer, type OutgoingEmail } from '../../../core/server/notifications/mailer'
import listsPost from '../../server/api/communications/lists/index.post'
import wordingPost from '../../server/api/communications/lists/[id]/wordings.post'
import signupPost from '../../server/api/communications/signup.post'
import confirmPost from '../../server/api/communications/confirm/index.post'
import confirmAgainPost from '../../server/api/communications/confirm/again.post'
import manageGet from '../../server/api/communications/manage/[token].get'
import managePost from '../../server/api/communications/manage/[token].post'
import preferencesLinkPost from '../../server/api/communications/manage/[token]/preferences-link.post'
import preferencesGet from '../../server/api/communications/preferences/[token].get'
import preferencesPost from '../../server/api/communications/preferences/[token].post'
import purgeTask from '../../server/tasks/purge-expired'
import { manageLink } from '../../server/links'

const handle = server({
  'POST /api/communications/lists': listsPost,
  'POST /api/communications/lists/:id/wordings': wordingPost,
  'POST /api/communications/signup': signupPost,
  'POST /api/communications/confirm': confirmPost,
  'POST /api/communications/confirm/again': confirmAgainPost,
  'GET /api/communications/manage/:token': manageGet,
  'POST /api/communications/manage/:token': managePost,
  'POST /api/communications/manage/:token/preferences-link': preferencesLinkPost,
  'GET /api/communications/preferences/:token': preferencesGet,
  'POST /api/communications/preferences/:token': preferencesPost,
})
const staff = owner(['communications.list.manage'])
const visitor = { kind: 'anonymous' as const }
type Answer = { status: number, body: Record<string, unknown> }
async function req(method: string, path: string, body?: unknown, actor: object = visitor): Promise<Answer> {
  const r = await call(handle, method, path, { actor: actor as never, body, headers: { 'idempotency-key': newId('idk') } })
  return { status: r.status, body: await r.json() as Record<string, unknown> }
}

const mails: OutgoingEmail[] = []
const linkIn = (mail: OutgoingEmail | undefined, kind: 'confirm' | 'manage' | 'preferences') => {
  const found = mail?.text.match(new RegExp(`/mailing/${kind}/([^)\\s"]+)`))?.[1]
  expect(found, `no ${kind} link in ${mail?.text}`).toBeTruthy()
  return decodeURIComponent(found!)
}
async function inbox(): Promise<OutgoingEmail[]> {
  await deliver()
  return mails.splice(0)
}

let n = 0
async function list(side: 'audience' | 'members' = 'audience'): Promise<{ id: string, key: string, name: string }> {
  const key = `mail-${++n}-${Date.now() % 100_000}`
  const name = `Mailing ${n}`
  const r = await req('POST', '/api/communications/lists', { key, name, side, joinMode: 'open' }, staff)
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  const id = r.body.listId as string
  expect((await req('POST', `/api/communications/lists/${id}/wordings`, { text: 'Send me news of shows.' }, staff)).status).toBe(200)
  return { id, key, name }
}
const subscription = async (listId: string, email: string) => (await rows<{ id: string, state: string, confirm_expires_at: number | null, unsubscribe_reason: string | null }>(
  'SELECT id, state, confirm_expires_at, unsubscribe_reason FROM communications_subscriptions WHERE list_id = ? AND email = ?', listId, email))[0]
const actions = async (listId: string, email: string) => (await rows<{ action: string, source: string }>(
  'SELECT action, source FROM communications_consent_records WHERE list_id = ? AND email = ? ORDER BY rowid', listId, email)).map(r => `${r.action}:${r.source}`)
const address = () => `reader${++n}@example.org`

async function signUp(email: string, ...keys: string[]): Promise<Answer> {
  return req('POST', '/api/communications/signup', { email, lists: keys })
}
async function confirmed(listKey: string, email: string): Promise<string> {
  expect((await signUp(email, listKey)).body).toEqual({ state: 'check-email' })
  const [mail] = await inbox()
  expect((await req('POST', '/api/communications/confirm', { token: linkIn(mail, 'confirm') })).status).toBe(200)
  return linkIn(mail, 'manage')
}

beforeAll(async () => {
  resetRateLimits()
  await setModule('communications', true)
  await saveKey('CORE_TURNSTILE_SECRET_KEY', null)
  for (const [key, value] of Object.entries({ 'core.notifications.sending-domain': 'mail.example.org', 'core.notifications.verified-domain': 'mail.example.org', 'core.site.name': 'The Test Theatre', 'core.site.origin': 'https://theatre.example.org' }))
    await setSetting(key, value)
})
beforeEach(() => {
  mails.length = 0
  sent.length = 0
  resetRateLimits()
  setMailer(async (email) => {
    mails.push(email)
    return { messageId: `<${newId('msg')}@mail.example.org>` }
  })
})
afterEach(() => setMailer())

describe('signing up without an account (COM-03)', () => {
  it('makes a pending row and a requested record, and sends one confirmation with its two links', async () => {
    const news = await list()
    const email = address()
    expect((await signUp(email.toUpperCase(), news.key)).body).toEqual({ state: 'check-email' })
    expect(await subscription(news.id, email)).toMatchObject({ state: 'pending' })
    expect(await actions(news.id, email)).toEqual(['requested:signup'])
    const [mail, ...more] = await inbox()
    expect(more).toHaveLength(0)
    expect(mail).toMatchObject({ to: email, subject: `Please confirm: ${news.name} from The Test Theatre` })
    expect(linkIn(mail, 'confirm')).not.toContain('csub_')
    linkIn(mail, 'manage')
  })

  it('answers the same for an address already on the list, and tells that address instead', async () => {
    const news = await list()
    const email = address()
    await confirmed(news.key, email)
    expect((await signUp(email, news.key)).body).toEqual({ state: 'check-email' })
    const [mail] = await inbox()
    expect(mail).toMatchObject({ to: email, subject: `You are already on ${news.name}` })
    expect(await actions(news.id, email)).toEqual(['requested:signup', 'granted:link'])
  })

  it('with double opt-in off, by the list or the setting, joins at once and sends the manage link', async () => {
    const [byList, bySetting] = [await list(), await list()]
    await rows('UPDATE communications_lists SET double_opt_in = 0 WHERE id = ?', byList.id)
    const email = address()
    expect((await signUp(email, byList.key)).body).toEqual({ state: 'check-email' })
    expect(await subscription(byList.id, email)).toMatchObject({ state: 'subscribed' })
    const [mail, ...more] = await inbox()
    expect(more).toHaveLength(0)
    expect(mail).toMatchObject({ to: email, subject: `You are on ${byList.name}` })
    expect((await req('GET', `/api/communications/manage/${linkIn(mail, 'manage')}`)).body).toMatchObject({ list: byList.name, state: 'subscribed' })

    await setSetting('communications.consent.double-opt-in', false)
    try {
      expect((await signUp(email, bySetting.key)).body).toEqual({ state: 'check-email' })
      expect((await inbox()).map(m => m.subject)).toEqual([`You are on ${bySetting.name}`])
    }
    finally { await clearSetting('communications.consent.double-opt-in') }
  })

  it('refuses a list that cannot be joined from the website', async () => {
    expect((await signUp(address(), 'no-such-list')).body.code).toBe('communications.signup.unknown-list')
  })
})

describe('the confirm link (COM-04)', () => {
  it('subscribes once, with a granted record naming the wording asked, and then stops working', async () => {
    const news = await list()
    const email = address()
    await signUp(email, news.key)
    const token = linkIn((await inbox())[0], 'confirm')
    expect((await req('POST', '/api/communications/confirm', { token })).body).toEqual({ list: news.name, state: 'subscribed' })
    expect(await subscription(news.id, email)).toMatchObject({ state: 'subscribed', confirm_expires_at: null })
    const [requested, granted] = await rows<{ wording_id: string | null }>('SELECT wording_id FROM communications_consent_records WHERE list_id = ? AND email = ? ORDER BY rowid', news.id, email)
    expect(granted!.wording_id).toBe(requested!.wording_id)
    expect((await req('POST', '/api/communications/confirm', { token })).body.code).toBe('communications.link.invalid')
    expect((await req('POST', '/api/communications/confirm', { token: 'made-up' })).body.code).toBe('communications.link.invalid')
  })

  it('refuses an out-of-date link but sends a fresh one while the sign-up still waits', async () => {
    const news = await list()
    const email = address()
    await signUp(email, news.key)
    const old = linkIn((await inbox())[0], 'confirm')
    await rows('UPDATE communications_subscriptions SET confirm_expires_at = 1 WHERE list_id = ? AND email = ?', news.id, email)
    expect((await req('POST', '/api/communications/confirm', { token: old })).status).toBe(404)
    expect((await req('POST', '/api/communications/confirm/again', { token: old })).body).toEqual({ sent: true })
    const fresh = linkIn((await inbox())[0], 'confirm')
    expect(fresh).not.toBe(old)
    expect((await req('POST', '/api/communications/confirm', { token: fresh })).body).toMatchObject({ state: 'subscribed' })
  })
})

describe('the manage link (COM-07, COM-09)', () => {
  it('names the list, changes nothing on a GET, and leaves on the button, harmless to repeat', async () => {
    const news = await list()
    const email = address()
    const token = await confirmed(news.key, email)
    expect((await req('GET', `/api/communications/manage/${token}`)).body).toEqual({ list: news.name, side: 'audience', state: 'subscribed' })
    expect(await subscription(news.id, email)).toMatchObject({ state: 'subscribed' })
    expect((await req('POST', `/api/communications/manage/${token}`, { action: 'leave' })).status).toBe(200)
    expect((await req('POST', `/api/communications/manage/${token}`, { action: 'leave' })).status).toBe(200)
    expect(await subscription(news.id, email)).toMatchObject({ state: 'unsubscribed', unsubscribe_reason: 'link' })
    expect(await actions(news.id, email)).toEqual(['requested:signup', 'granted:link', 'withdrawn:link'])
  })

  it('gives the one answer for a changed, made-up or out-of-date link', async () => {
    const news = await list()
    const token = await confirmed(news.key, address())
    expect((await req('GET', `/api/communications/manage/${token}`)).status).toBe(200)
    const [id, expires, keyId, signature] = token.split('.')
    const otherId = newId('csub')
    for (const bad of [`${otherId}.${expires}.${keyId}.${signature}`, `${id}.${(Number.parseInt(expires!, 36) + 1).toString(36)}.${keyId}.${signature}`, 'nothing', `${token}.x`]) // not-policy: base 36
      expect((await req('GET', `/api/communications/manage/${bad}`)).body.code).toBe('communications.link.invalid')
    const row = await rows<{ id: string }>('SELECT id FROM communications_subscriptions WHERE list_id = ?', news.id)
    const outOfDate = await inContext(async () => {
      const realNow = Date.now
      Date.now = () => realNow() - 3 * 365 * 86_400_000 // not-policy: three years ago
      try {
        return (await manageLink(row[0]!.id)).split('/mailing/manage/')[1]!
      }
      finally {
        Date.now = realNow
      }
    })
    expect((await req('GET', `/api/communications/manage/${outOfDate}`)).body.code).toBe('communications.link.invalid')
  })

  it('stops every list on that side for an address', async () => {
    const [first, second] = [await list(), await list()]
    const email = address()
    const token = await confirmed(first.key, email)
    await confirmed(second.key, email)
    expect((await req('POST', `/api/communications/manage/${token}`, { action: 'stop-all' })).status).toBe(200)
    expect(await subscription(first.id, email)).toMatchObject({ state: 'unsubscribed' })
    expect(await subscription(second.id, email)).toMatchObject({ state: 'unsubscribed' })
  })
})

describe('the preferences link (COM-07)', () => {
  it('sends a link that shows the lists, rejoins one without asking again, and then stops working', async () => {
    const [news, offers] = [await list(), await list()]
    const email = address()
    const token = await confirmed(news.key, email)
    await req('POST', `/api/communications/manage/${token}`, { action: 'leave' })
    expect((await req('POST', `/api/communications/manage/${token}/preferences-link`, {})).body).toEqual({ sent: true })
    const [mail] = await inbox()
    expect(mail).toMatchObject({ to: email, subject: 'Your mailing lists at The Test Theatre' })
    const prefs = linkIn(mail, 'preferences')

    const view = (await req('GET', `/api/communications/preferences/${prefs}`)).body as { side: string, lists: { listId: string, on: boolean }[] }
    expect(view.side).toBe('audience')
    expect(view.lists.find(l => l.listId === news.id)).toMatchObject({ on: false })
    expect(view.lists.find(l => l.listId === offers.id)).toMatchObject({ on: false })
    expect((await req('POST', `/api/communications/preferences/${prefs}`, { changes: [{ listId: news.id, on: true }, { listId: offers.id, on: true }] })).body).toEqual({ saved: true })
    expect(await subscription(news.id, email)).toMatchObject({ state: 'subscribed' })
    expect(await subscription(offers.id, email)).toMatchObject({ state: 'subscribed' })
    expect(await inbox()).toHaveLength(0)
    expect((await req('GET', `/api/communications/preferences/${prefs}`)).body.code).toBe('communications.link.invalid')
  })
})

describe('signing up while signed in', () => {
  it('joins for the account at once, with no email', async () => {
    const news = await list()
    const accountId = newId('acc')
    await rows('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, \'self\', ?, ?)', accountId, 'Signed In', Date.now(), Date.now())
    const r = await req('POST', '/api/communications/signup', { lists: [news.key] }, owner([], { accountId }))
    expect(r.body).toEqual({ state: 'subscribed' })
    expect((await rows<{ state: string, source: string }>('SELECT state, source FROM communications_subscriptions WHERE list_id = ? AND account_id = ?', news.id, accountId))[0]).toEqual({ state: 'subscribed', source: 'account' })
    expect(await inbox()).toHaveLength(0)
  })
})

describe('the daily purge (part 3)', () => {
  it('forgets a sign-up never confirmed within the window, leaving an expired record, and keeps the rest', async () => {
    const news = await list()
    const [late, waiting] = [address(), address()]
    await signUp(late, news.key)
    await signUp(waiting, news.key)
    await rows('UPDATE communications_subscriptions SET confirm_expires_at = 1 WHERE list_id = ? AND email = ?', news.id, late)
    await inContext(async () => {
      const unit = createUnit()
      await purgeTask(unit.view())
      await unit.commit()
    }, { kind: 'job' })
    expect(await subscription(news.id, late)).toBeUndefined()
    expect(await actions(news.id, late)).toEqual(['requested:signup', 'expired:signup'])
    expect(await subscription(news.id, waiting)).toMatchObject({ state: 'pending' })
  })

  it('keeps a lapsed sign-up for one more window, so a new link can still be sent', async () => {
    const news = await list()
    const lapsed = address()
    await signUp(lapsed, news.key)
    const old = linkIn((await inbox())[0], 'confirm')
    await rows('UPDATE communications_subscriptions SET confirm_expires_at = ? WHERE list_id = ? AND email = ?', Date.now() - 3_600_000, news.id, lapsed)
    await inContext(async () => {
      const unit = createUnit()
      await purgeTask(unit.view())
      await unit.commit()
    }, { kind: 'job' })
    expect(await subscription(news.id, lapsed)).toMatchObject({ state: 'pending' })
    expect((await req('POST', '/api/communications/confirm/again', { token: old })).body).toEqual({ sent: true })
    expect((await req('POST', '/api/communications/confirm', { token: linkIn((await inbox())[0], 'confirm') })).body).toMatchObject({ state: 'subscribed' })
  })
})
