// C-31: a theatre rewords a message. A draft is saved and previewed, publishing makes a version that
// later sends use and record, the shipped words can come back, and a test goes to the writer only.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest'
import listTypes from '../../server/api/core/messages/index.get'
import getType from '../../server/api/core/messages/[type]/index.get'
import saveDraft from '../../server/api/core/messages/[type]/draft.put'
import discardDraft from '../../server/api/core/messages/[type]/draft.delete'
import publish from '../../server/api/core/messages/[type]/publish.post'
import shipped from '../../server/api/core/messages/[type]/shipped.post'
import preview from '../../server/api/core/messages/[type]/preview.post'
import test from '../../server/api/core/messages/[type]/test.post'
import { changeSetting, createUnit, isRefusal, newId } from '#kit'
import { runJob } from '#kit/jobs'
import { resetRateLimits } from '#kit/ratelimit'
import { setMailer, type OutgoingEmail } from '../../server/notifications/mailer'
import { publishDraft } from '../../server/notifications/templates'
import { notify } from '../../server/services'
import { call, env, inContext, person, rows, sent, server } from '../../../../tests/integration/helpers'

const handle = server({
  'GET /api/core/messages': listTypes,
  'GET /api/core/messages/:type': getType,
  'PUT /api/core/messages/:type/draft': saveDraft,
  'DELETE /api/core/messages/:type/draft': discardDraft,
  'POST /api/core/messages/:type/publish': publish,
  'POST /api/core/messages/:type/shipped': shipped,
  'POST /api/core/messages/:type/preview': preview,
  'POST /api/core/messages/:type/test': test,
})
const TYPE = 'notify.receipt'
const mails: OutgoingEmail[] = []
let editor: ReturnType<typeof person>

async function json<T = any>(response: Promise<Response>): Promise<{ status: number, body: T }> {
  const r = await response
  return { status: r.status, body: await r.json() as T }
}
const api = (method: string, path: string, body?: unknown, actor = editor) => json(call(handle, method, `/api/core/messages${path}`, { actor, body }))

async function account(address: string): Promise<string> {
  const id = newId('acc')
  const emailId = newId('aem')
  await env.DB.batch([
    env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at, audience_email_id, members_email_id) VALUES (?, \'Sam\', \'guest\', ?, ?, ?)').bind(id, Date.now(), emailId, emailId),
    env.DB.prepare('INSERT INTO core_account_emails (id, account_id, address, verified_at, added_by, created_at) VALUES (?, ?, ?, ?, \'checkout\', ?)').bind(emailId, id, address, Date.now(), Date.now()),
  ])
  return id
}

/** Sends the receipt and runs its email job; answers the notification's id. */
async function receipt(order: string): Promise<string> {
  const to = await account(`${order.toLowerCase()}@example.org`)
  const [id] = await inContext(async () => {
    const unit = createUnit()
    const ids = await notify(unit.view(), TYPE, { to, variables: { order } })
    await unit.commit()
    return ids
  })
  for (const message of sent.splice(0)) await inContext(() => runJob(message.jobId), { kind: 'job' })
  return id!
}

async function logged(notificationId: string) {
  return rows<{ channel: string, template_id: string | null }>('SELECT channel, template_id FROM core_notification_deliveries WHERE notification_id = ? ORDER BY channel', notificationId)
}

async function setSetting(key: string, value: unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), key, value, { reset: value === null, confirm: true })
    await unit.commit()
  })
}

beforeAll(async () => {
  for (const [key, value] of Object.entries({ 'core.notifications.sending-domain': 'mail.example.org', 'core.notifications.verified-domain': 'mail.example.org' }))
    await setSetting(key, value)
  editor = person(['core.template.edit'], { accountId: await account('editor@example.org') })
})

beforeEach(() => {
  resetRateLimits()
  mails.length = 0
  sent.length = 0
  setMailer(async (email) => {
    mails.push(email)
    return { messageId: `<${newId('msg')}@mail.example.org>` }
  })
})

describe('rewording a message', () => {
  it('lists the worded types of modules that are on, and refuses a type whose words a person writes', async () => {
    const { status, body } = await api('GET', '')
    expect(status).toBe(200)
    expect(body.types).toContainEqual(expect.objectContaining({ id: TYPE, module: 'notify', subject: 'Your order {{ order }}', own: false, draft: false }))
    expect(body.types.map((t: { id: string }) => t.id)).not.toContain('core.digest.members')
    expect((await api('GET', '/core.digest.members')).status).toBe(404)
    expect((await api('GET', '', undefined, person([]))).status).toBe(403)
  })

  it('refuses a variable the type does not declare when the draft is saved', async () => {
    const { status, body } = await api('PUT', `/${TYPE}/draft`, { subject: 'Seat {{ seat }}', body: 'Order {{ order }}' })
    expect(status).toBe(422)
    expect(body.code).toBe('core.template.unknown-variable')
    expect((await api('GET', `/${TYPE}`)).body.draft).toBeNull()
  })

  it('previews the words as typed in the brand with sample values, and writes nothing', async () => {
    await setSetting('core.site.origin', 'https://theatre.example.org')
    try {
      const { status, body } = await api('POST', `/${TYPE}/preview`, { subject: 'Order {{ order }} is in', body: 'Thanks for **{{ order }}**.', action: 'See the order' })
      expect(status).toBe(200)
      expect(body.subject).toBe('Order [order] is in')
      expect(body.html).toContain('<strong>[order]</strong>')
      expect(body.text).toContain('See the order: https://theatre.example.org/account/orders/')
      expect((await api('GET', `/${TYPE}`)).body.draft).toBeNull()
    }
    finally {
      await setSetting('core.site.origin', null)
    }
  })

  it('sends the old words until the draft is published, and records which version each send used', async () => {
    const before = await receipt('A1')
    expect(await logged(before)).toEqual([{ channel: 'email', template_id: null }, { channel: 'inbox', template_id: null }])

    expect((await api('PUT', `/${TYPE}/draft`, { subject: 'Order {{ order }} is confirmed', body: 'We have order **{{ order }}**.' })).status).toBe(200)
    const meanwhile = await receipt('A2')
    expect(mails.at(-1)!.subject).toBe('Your order A2')
    expect(await logged(meanwhile)).toEqual([{ channel: 'email', template_id: null }, { channel: 'inbox', template_id: null }])

    const published = await api('POST', `/${TYPE}/publish`, {})
    expect(published).toMatchObject({ status: 200, body: { version: 1 } })
    const after = await receipt('A3')
    expect(mails.at(-1)!.subject).toBe('Order A3 is confirmed')
    expect(mails.at(-1)!.text).toContain('We have order A3.')
    expect(await logged(after)).toEqual([{ channel: 'email', template_id: published.body.id }, { channel: 'inbox', template_id: published.body.id }])
    const [inbox] = await rows<{ title: string }>('SELECT i.title FROM core_inbox_items i JOIN core_notification_deliveries d ON d.id = i.delivery_id WHERE d.notification_id = ?', after)
    expect(inbox!.title).toBe('Order A3 is confirmed')
    // The earlier sends still record the shipped wording.
    expect(await logged(before)).toEqual([{ channel: 'email', template_id: null }, { channel: 'inbox', template_id: null }])

    const view = (await api('GET', `/${TYPE}`)).body
    expect(view).toMatchObject({ draft: null, inUse: { subject: 'Order {{ order }} is confirmed' }, versions: [{ version: 1, useShipped: false }] })
    expect((await api('GET', '')).body.types).toContainEqual(expect.objectContaining({ id: TYPE, own: true, subject: 'Order {{ order }} is confirmed' }))
  })

  it('goes back to the shipped words as a new version, keeping the old ones', async () => {
    const back = await api('POST', `/${TYPE}/shipped`, {})
    expect(back).toMatchObject({ status: 200, body: { version: 2 } })
    const id = await receipt('A4')
    expect(mails.at(-1)!.subject).toBe('Your order A4')
    expect(await logged(id)).toEqual([{ channel: 'email', template_id: null }, { channel: 'inbox', template_id: null }])
    expect((await api('GET', `/${TYPE}`)).body).toMatchObject({ inUse: null, versions: [{ version: 2, useShipped: true }, { version: 1, useShipped: false }] })
  })

  it('refuses a second publish of the same draft made at the same time', async () => {
    expect((await api('PUT', `/${TYPE}/draft`, { subject: 'Order {{ order }}', body: 'Order {{ order }} again.' })).status).toBe(200)
    const outcome = await inContext(async () => {
      const first = createUnit()
      const second = createUnit()
      await publishDraft(first.view(), TYPE)
      await publishDraft(second.view(), TYPE)
      await first.commit()
      return second.commit().then(() => null, (e: unknown) => e)
    }, editor)
    expect(isRefusal(outcome) && outcome.code).toBe('core.template.changed')
    expect((await api('GET', `/${TYPE}`)).body.versions.map((v: { version: number }) => v.version)).toEqual([3, 2, 1])
  })

  it('sends a test of the draft to the writer only, and discards a draft without touching what is in use', async () => {
    expect((await api('PUT', `/${TYPE}/draft`, { subject: 'Draft {{ order }}', body: 'Not yet published.' })).status).toBe(200)
    expect((await api('POST', `/${TYPE}/test`, {})).status).toBe(200)
    for (const message of sent.splice(0)) await inContext(() => runJob(message.jobId), { kind: 'job' })
    expect(mails).toEqual([expect.objectContaining({ to: 'editor@example.org', subject: 'Test: Draft [order]' })])

    expect((await api('DELETE', `/${TYPE}/draft`, {})).status).toBe(200)
    expect((await api('GET', `/${TYPE}`)).body).toMatchObject({ draft: null, inUse: { subject: 'Order {{ order }}' } })
  })
})
