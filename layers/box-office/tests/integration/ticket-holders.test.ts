// N7 and Communications' COM-20 and COM-21: everyone booked for a performance or a production, as an
// audience source a notice may go to; from the production's Messages tab, to a guest's address too.
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest'
import { newId } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { setAccessProvider } from '#kit/access'
import { identityAccess } from '../../../core/server/identity/access'
import { setMailer, type OutgoingEmail } from '../../../core/server/notifications/mailer'
import { setSetting } from '../../../core/tests/integration/identity/helpers'
import { call, deliver, inContext, keptOff, owner, rows, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import { audienceSource } from '../../../communications/server/sources'
import campaignsPost from '../../../communications/server/api/communications/campaigns/index.post'
import campaignPatch from '../../../communications/server/api/communications/campaigns/[id].patch'
import campaignGet from '../../../communications/server/api/communications/campaigns/[id].get'
import schedulePost from '../../../communications/server/api/communications/campaigns/[id]/schedule.post'
import messagesGet from '../../../communications/server/api/communications/productions/[id]/messages.get'
import performanceMessagesGet from '../../../communications/server/api/communications/performances/[id]/messages.get'
import recordTabs from '../../../core/server/api/core/record-tabs.get'
import { buy, house, ready, req, type House } from './stage'

const notices = server({
  'POST /api/communications/campaigns': campaignsPost,
  'PATCH /api/communications/campaigns/:id': campaignPatch,
  'GET /api/communications/campaigns/:id': campaignGet,
  'POST /api/communications/campaigns/:id/schedule': schedulePost,
  'GET /api/communications/productions/:id/messages': messagesGet,
  'GET /api/communications/performances/:id/messages': performanceMessagesGet,
  'GET /api/core/record-tabs': recordTabs,
})
const staff = owner(['communications.notice.send', 'communications.campaign.read', 'box-office.order.sell', 'core.production.view'])
const reader = owner(['communications.campaign.read'])
async function ask(method: string, path: string, body?: unknown, actor = staff) {
  const r = await call(notices, method, path, { actor, body, headers: { 'idempotency-key': newId('idk') } })
  return { status: r.status, body: await r.json() as Record<string, any> }
}
const mails: OutgoingEmail[] = []
let guests = 0

/** A confirmed free booking by a guest checking out with an address; the account Box office made for them. */
async function booked(h: House): Promise<{ orderId: string, accountId: string, address: string }> {
  const made = await buy(h, 1)
  if (!made.ok) throw new Error(made.code)
  const address = `holder${++guests}-${Date.now() % 100_000}@example.org`
  const done = await req('POST', `/api/box-office/baskets/${made.basket.orderId}/checkout`, { expectedTotalMinor: 0, email: address }, null, { 'x-basket-token': made.basket.token })
  expect(done.body.state, JSON.stringify(done.body)).toBe('confirmed')
  const [order] = await rows<{ account_id: string }>('SELECT account_id FROM box_office_orders WHERE id = ?', made.basket.orderId)
  return { orderId: made.basket.orderId, accountId: order!.account_id, address }
}
async function freeHouse(of?: House): Promise<House> {
  const h = await house(10, of ? { of } : {})
  if (!of) expect((await req('POST', `/api/box-office/productions/${h.productionId}/prices`, { prices: [{ bandId: h.bandId, ticketTypeId: h.fullId, amountMinor: 0 }] })).status).toBe(200)
  return h
}
const source = (key: string) => inContext(() => audienceSource(key))

beforeAll(async () => {
  await ready()
  await setModule('communications', true)
  for (const [key, value] of Object.entries({ 'core.notifications.sending-domain': 'mail.example.org', 'core.notifications.verified-domain': 'mail.example.org', 'core.site.name': 'The Test Theatre', 'core.site.origin': 'https://theatre.example.org' }))
    await setSetting(key, value)
  setMailer(async (email) => {
    mails.push(email)
    return { messageId: `<${newId('msg')}@mail.example.org>` }
  })
})
afterEach(() => resetRateLimits())
afterAll(() => {
  setMailer()
  setAccessProvider(testAccess)
})

describe('ticket holders as an audience source (N7)', () => {
  it('counts and pages the accounts with a live booking, once each, and leaves out a cancelled order', async () => {
    const first = await freeHouse()
    const second = await freeHouse(first)
    const ada = await booked(first)
    const ben = await booked(first)
    const gone = await booked(first)
    await rows('UPDATE box_office_orders SET state = \'cancelled\' WHERE id = ?', gone.orderId)
    const later = await booked(second)

    const performance = await source('box-office.ticket-holders-of-performance')
    expect(performance).toMatchObject({ side: 'audience', notices: true, ability: 'box-office.order.sell', abilityOn: 'performance' })
    expect(await inContext(() => performance.count({ performance: first.performanceId }))).toBe(2)
    expect(await inContext(() => performance.page({ performance: first.performanceId }, null))).toEqual({ subjects: [ada.accountId, ben.accountId].sort().map(accountId => ({ accountId })), next: null })

    const production = await source('box-office.ticket-holders-of-production')
    expect(await inContext(() => production.count({ production: first.productionId }))).toBe(3)
    const page = await inContext(() => production.page({ production: first.productionId }, [ada.accountId, ben.accountId, later.accountId].sort()[0]!))
    expect(page.subjects).toHaveLength(2)

    expect(await inContext(() => performance.includes!({ performance: first.performanceId }, ada.accountId))).toBe(true)
    expect(await inContext(() => performance.includes!({ performance: first.performanceId }, gone.accountId))).toBe(false)
    expect(await inContext(() => performance.includes!({ performance: first.performanceId }, later.accountId))).toBe(false)
    expect(await inContext(() => production.includes!({ production: first.productionId }, later.accountId))).toBe(true)
  })
})

describe('a notice from a production\'s Messages tab (COM-21)', () => {
  it.skipIf(keptOff('communications'))('offers the production and each performance, reaches the guests booked, and leaves out one with no address', async () => {
    const first = await freeHouse()
    const guest = await booked(first)
    const lost = await booked(first)
    await rows('UPDATE core_accounts SET audience_email_id = NULL WHERE id = ?', lost.accountId)

    const tab = (await ask('GET', `/api/communications/productions/${first.productionId}/messages`)).body
    expect(tab.canSend).toBe(true)
    const choice = tab.choices.find((c: any) => c.sourceKey === 'box-office.ticket-holders-of-performance')
    expect(choice).toMatchObject({ params: { performance: first.performanceId }, startsAt: expect.any(Number) })
    expect(tab.choices.map((c: any) => c.sourceKey)).toEqual(expect.arrayContaining(['box-office.ticket-holders-of-production', 'communications.production-team']))
    expect((await ask('GET', `/api/communications/productions/${first.productionId}/messages`, undefined, reader)).body).toMatchObject({ canSend: false, choices: [] })

    const made = await ask('POST', '/api/communications/campaigns', { name: 'Car park', source: choice.sourceKey, params: choice.params, reason: 'access' })
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    const id = made.body.campaignId as string
    expect((await ask('PATCH', `/api/communications/campaigns/${id}`, { subject: 'The car park is shut tonight', body: 'Hello {{ first_name | there }},\n\nPlease use the street.' })).status).toBe(200)
    expect((await ask('POST', `/api/communications/campaigns/${id}/schedule`, { confirmed: true })).status).toBe(200)
    setAccessProvider(identityAccess)
    try { await deliver() }
    finally { setAccessProvider(testAccess) }

    expect((await ask('GET', `/api/communications/campaigns/${id}`)).body).toMatchObject({ state: 'sent', side: 'audience', recipientsTotal: 2, handedCount: 1, excludedCount: 1, about: { type: 'core.performance', id: first.performanceId } })
    expect(await rows('SELECT account_id, reason FROM communications_campaign_recipients WHERE campaign_id = ? AND state = \'excluded\'', id)).toEqual([{ account_id: lost.accountId, reason: 'unreachable' }])
    expect(mails.filter(m => m.subject === 'The car park is shut tonight').map(m => m.to)).toEqual([guest.address])
    expect((await ask('GET', `/api/communications/productions/${first.productionId}/messages`)).body.notices).toEqual([expect.objectContaining({ id, name: 'Car park', state: 'sent', handed: 1 })])
  })
})

describe('a performance\'s Messages tab (COM-21)', () => {
  it.skipIf(keptOff('communications'))('is on the performance page, offers only this performance, and lists only the notices about it', async () => {
    const first = await freeHouse()
    const second = await freeHouse(first)
    const tabs = (await ask('GET', `/api/core/record-tabs?record=core.performance&id=${first.performanceId}`, undefined, reader)).body.tabs.map((t: { id: string }) => t.id)
    expect(tabs).toContain('communications.performance-messages')

    const tab = (await ask('GET', `/api/communications/performances/${first.performanceId}/messages`)).body
    expect(tab.choices.length).toBeGreaterThan(0)
    expect(tab.choices.map((c: any) => c.params)).toEqual(tab.choices.map(() => ({ performance: first.performanceId })))
    const choice = tab.choices.find((c: any) => c.sourceKey === 'box-office.ticket-holders-of-performance')
    const made = await ask('POST', '/api/communications/campaigns', { name: 'Late start', source: choice.sourceKey, params: choice.params, reason: 'access' })
    expect(made.status, JSON.stringify(made.body)).toBe(200)
    const whole = await ask('POST', '/api/communications/campaigns', { name: 'Whole run', source: 'box-office.ticket-holders-of-production', params: { production: first.productionId }, reason: 'access' })
    expect(whole.status, JSON.stringify(whole.body)).toBe(200)

    expect((await ask('GET', `/api/communications/performances/${first.performanceId}/messages`)).body.notices.map((n: any) => n.id)).toEqual([made.body.campaignId])
    expect((await ask('GET', `/api/communications/performances/${second.performanceId}/messages`)).body.notices).toEqual([])
    expect((await ask('GET', `/api/communications/performances/${first.performanceId}/messages`, undefined, reader)).body).toMatchObject({ canSend: false, choices: [] })
    expect((await ask('GET', '/api/communications/performances/perf_missing/messages')).status).toBe(404)
  })
})
