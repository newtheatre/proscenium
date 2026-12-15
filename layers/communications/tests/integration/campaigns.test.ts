// COM-12, COM-13, COM-15, COM-17 and COM-20 (part 3): a notice drafted to a production's team, its
// content checks, the moves a person makes, the snapshot and hand-over in tranches, once each.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createUnit, newId } from '#kit'
import { resetRateLimits } from '#kit/ratelimit'
import { setAccessProvider } from '#kit/access'
import { identityAccess } from '../../../core/server/identity/access'
import { setMailer, type OutgoingEmail } from '../../../core/server/notifications/mailer'
import createProduction from '../../../core/server/api/core/productions/index.post'
import addCredit from '../../../core/server/api/core/productions/[id]/credits/index.post'
import { listTerms } from '../../../core/server/vocabularies/service'
import { setSetting } from '../../../core/tests/integration/identity/helpers'
import { call, deliver, inContext, owner, rows, sent, server, setModule, testAccess } from '../../../../tests/integration/helpers'
import campaignsPost from '../../server/api/communications/campaigns/index.post'
import campaignGet from '../../server/api/communications/campaigns/[id].get'
import campaignPatch from '../../server/api/communications/campaigns/[id].patch'
import campaignDelete from '../../server/api/communications/campaigns/[id].delete'
import schedulePost from '../../server/api/communications/campaigns/[id]/schedule.post'
import unschedulePost from '../../server/api/communications/campaigns/[id]/unschedule.post'
import cancelPost from '../../server/api/communications/campaigns/[id]/cancel.post'
import testPost from '../../server/api/communications/campaigns/[id]/test.post'
import resultsGet from '../../server/api/communications/campaigns/[id]/results.get'
import imagesPost from '../../server/api/communications/campaigns/[id]/images.post'
import previewGet from '../../server/api/communications/campaigns/[id]/preview.get'
import { handOver, prepareCampaign, startCampaign } from '../../server/engine'
import { runScheduler } from '#kit/jobs'

const handle = server({
  'POST /api/core/productions': createProduction,
  'POST /api/core/productions/:id/credits': addCredit,
  'POST /api/communications/campaigns': campaignsPost,
  'GET /api/communications/campaigns/:id': campaignGet,
  'PATCH /api/communications/campaigns/:id': campaignPatch,
  'DELETE /api/communications/campaigns/:id': campaignDelete,
  'POST /api/communications/campaigns/:id/schedule': schedulePost,
  'POST /api/communications/campaigns/:id/unschedule': unschedulePost,
  'POST /api/communications/campaigns/:id/cancel': cancelPost,
  'POST /api/communications/campaigns/:id/test': testPost,
  'GET /api/communications/campaigns/:id/results': resultsGet,
  'POST /api/communications/campaigns/:id/images': imagesPost,
  'GET /api/communications/campaigns/:id/preview': previewGet,
})
const mails: OutgoingEmail[] = []
const AT = Date.now()
let n = 0
let sender: string
let staff: ReturnType<typeof owner>

async function account(name: string, address: string | null): Promise<string> {
  const id = newId('acc')
  await rows('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, \'self\', ?, ?)', id, name, AT, AT)
  if (address) {
    const email = newId('aem')
    await rows('INSERT INTO core_account_emails (id, account_id, address, verified_at, added_by, created_at) VALUES (?, ?, ?, ?, \'self\', ?)', email, id, address, AT, AT)
    await rows('UPDATE core_accounts SET audience_email_id = ? WHERE id = ?', email, id)
  }
  return id
}
async function req(method: string, path: string, body?: unknown, actor = staff) {
  const r = await call(handle, method, path, { actor, body, headers: { 'idempotency-key': newId('idk') } })
  return { status: r.status, body: await r.json() as Record<string, any> }
}
/** A production whose team is these accounts. */
async function team(...accountIds: string[]): Promise<string> {
  const production = (await req('POST', '/api/core/productions', { title: `Notice test ${++n}`, kind: 'own' })).body.id as string
  const cast = (await inContext(() => listTerms('core.credit-section'))).find(t => t.slug === 'cast')!.id
  for (const accountId of accountIds) {
    const r = await req('POST', `/api/core/productions/${production}/credits`, { creditedName: 'Someone', role: `Part ${++n}`, sectionTermId: cast, accountId })
    expect(r.status, JSON.stringify(r.body)).toBe(200)
  }
  return production
}
async function draft(production: string): Promise<string> {
  const r = await req('POST', '/api/communications/campaigns', { name: `Call change ${++n}`, source: 'communications.production-team', params: { production }, reason: 'schedule' })
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  return r.body.campaignId as string
}
const words = { subject: 'Rehearsal moved, {{ first_name | everyone }}', body: 'Hello {{ first_name | there }},\n\nTonight starts at **8pm** at {{ theatre }}.\n\n---\n\n[See the call](https://theatre.example.org/call)' }
/** The queued jobs, run as the queue would, with the identity provider so a production's team can be read. */
async function runJobs(): Promise<void> {
  setAccessProvider(identityAccess)
  try { await deliver() }
  finally { setAccessProvider(testAccess) }
}
const inJob = (fn: (unit: ReturnType<typeof createUnit>) => Promise<void>) => inContext(async () => {
  setAccessProvider(identityAccess)
  try {
    const unit = createUnit()
    await fn(unit)
    await unit.commit()
  }
  finally { setAccessProvider(testAccess) }
}, { kind: 'job' })

beforeAll(async () => {
  resetRateLimits()
  await setModule('communications', true)
  for (const [key, value] of Object.entries({ 'core.notifications.sending-domain': 'mail.example.org', 'core.notifications.verified-domain': 'mail.example.org', 'core.site.name': 'The Test Theatre', 'core.site.origin': 'https://theatre.example.org', 'core.locale.time-zone': 'Europe/London' }))
    await setSetting(key, value)
  sender = await account('Sam Sender', `sam${AT}@example.org`)
  staff = owner(['communications.notice.send', 'communications.campaign.read', 'core.production.create', 'core.production.edit', 'core.production.view'], { accountId: sender })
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
afterAll(() => setAccessProvider(testAccess))

describe('a notice to a production\'s team (COM-20, COM-15)', () => {
  it('is checked before it leaves draft, then reaches each person once, in their own name, even when a job repeats', async () => {
    const ada = await account('Ada Lovelace', `ada${AT}@example.org`)
    const ben = await account('Ben', null)
    const campaign = await draft(await team(ada, ben))
    const refused = await req('POST', `/api/communications/campaigns/${campaign}/schedule`, { confirmed: true })
    expect(refused.body).toMatchObject({ code: 'communications.campaign.not-ready', detail: { problems: 'subject body' } })

    expect((await req('PATCH', `/api/communications/campaigns/${campaign}`, words)).status).toBe(200)
    expect((await req('GET', `/api/communications/campaigns/${campaign}`)).body).toMatchObject({ state: 'draft', kind: 'notice', side: 'members', reason: 'schedule', problems: [] })
    expect((await req('POST', `/api/communications/campaigns/${campaign}/schedule`, { confirmed: true })).status).toBe(200)
    await runJobs()

    expect((await req('GET', `/api/communications/campaigns/${campaign}`)).body).toMatchObject({ state: 'sent', recipientsTotal: 2, handedCount: 2, excludedCount: 0 })
    const toAda = mails.filter(m => m.to === `ada${AT}@example.org` && m.subject.includes('Rehearsal'))
    expect(toAda).toHaveLength(1)
    expect(toAda[0]!.subject).toBe('Rehearsal moved, Ada')
    expect(toAda[0]!.text).toContain('Hello Ada,')
    expect(toAda[0]!.html).toContain('<hr')
    expect(toAda[0]!.html).toContain('<strong>8pm</strong> at The Test Theatre')
    // Ben has no address: the inbox still reaches him.
    expect(await rows<{ title: string }>('SELECT title FROM core_inbox_items WHERE account_id = ? AND title LIKE \'Rehearsal%\'', ben)).toEqual([{ title: 'Rehearsal moved, Ben' }])

    await inJob(unit => handOver(unit.view(), { campaignId: campaign, tranche: 0 }))
    expect(await rows('SELECT id FROM core_notifications WHERE subject_type = \'communications.campaign\' AND subject_id = ?', campaign)).toHaveLength(2)

    const results = (await req('GET', `/api/communications/campaigns/${campaign}/results`)).body
    expect(results).toMatchObject({ handed: 2, excluded: {}, deliveries: { sent: 1, skipped: 1 }, final: false })
    expect(await rows<{ title: string }>('SELECT title FROM core_inbox_items WHERE account_id = ?', sender)).toEqual([expect.objectContaining({ title: expect.stringContaining('has gone') })])
  })

  it('refuses a source that is not for notices, and a sender who may not use the source', async () => {
    expect((await req('POST', '/api/communications/campaigns', { name: 'Everyone', source: 'communications.members', params: {}, reason: 'other' })).body.code).toBe('communications.notice.source')
    const production = await team(await account('Cal', null))
    const outsider = owner(['communications.notice.send'], { accountId: sender })
    expect((await req('POST', '/api/communications/campaigns', { name: 'Not mine', source: 'communications.production-team', params: { production }, reason: 'other' }, outsider)).status).toBe(403)
  })

  it('asks the source\'s own ability again of whoever changes, tests or schedules someone else\'s draft', async () => {
    const campaign = await draft(await team(await account('Gil', `gil${AT}@example.org`)))
    await req('PATCH', `/api/communications/campaigns/${campaign}`, words)
    const outsider = owner(['communications.notice.send'], { accountId: sender })
    expect((await req('PATCH', `/api/communications/campaigns/${campaign}`, { subject: 'Rewritten' }, outsider)).status).toBe(403)
    expect((await req('POST', `/api/communications/campaigns/${campaign}/images`, { fileId: newId('fil') }, outsider)).status).toBe(403)
    expect((await req('POST', `/api/communications/campaigns/${campaign}/test`, {}, outsider)).status).toBe(403)
    expect((await req('POST', `/api/communications/campaigns/${campaign}/schedule`, { confirmed: true }, outsider)).status).toBe(403)
    expect((await req('GET', `/api/communications/campaigns/${campaign}`)).body).toMatchObject({ state: 'draft', subject: words.subject })
    await runJobs()
    expect(mails.filter(m => m.subject.startsWith('Test:'))).toHaveLength(0)
  })
  it('asks the source\'s own ability of whoever unschedules or deletes someone else\'s notice (ruling 14, COM-W1)', async () => {
    const production = await team(await account('Hal', `hal${AT}@example.org`))
    const outsider = owner(['communications.notice.send'], { accountId: sender })
    const fresh = await draft(production)
    expect((await req('DELETE', `/api/communications/campaigns/${fresh}`, {}, outsider)).status).toBe(403)
    expect(await rows('SELECT id FROM communications_campaigns WHERE id = ?', fresh)).toHaveLength(1)

    const campaign = await draft(production)
    await req('PATCH', `/api/communications/campaigns/${campaign}`, words)
    expect((await req('POST', `/api/communications/campaigns/${campaign}/schedule`, { at: Date.now() + 3_600_000, confirmed: true })).status).toBe(200)
    expect((await req('POST', `/api/communications/campaigns/${campaign}/unschedule`, {}, outsider)).status).toBe(403)
    expect((await req('GET', `/api/communications/campaigns/${campaign}`)).body).toMatchObject({ state: 'scheduled' })
    expect((await req('POST', `/api/communications/campaigns/${campaign}/unschedule`, {})).status).toBe(200)
  })
})

describe('the moves a person makes (part 3)', () => {
  it('freezes once scheduled, unschedules, deletes only a draft never scheduled, and cancels what is pending', async () => {
    const production = await team(await account('Dee', `dee${AT}@example.org`), await account('Eve', `eve${AT}@example.org`))
    const never = await draft(production)
    expect((await req('DELETE', `/api/communications/campaigns/${never}`, {})).status).toBe(200)

    const campaign = await draft(production)
    await req('PATCH', `/api/communications/campaigns/${campaign}`, words)
    expect((await req('POST', `/api/communications/campaigns/${campaign}/schedule`, { at: Date.now() + 3_600_000, confirmed: true })).status).toBe(200)
    expect((await req('PATCH', `/api/communications/campaigns/${campaign}`, { subject: 'Changed' })).body.code).toBe('communications.campaign.frozen')
    expect((await req('POST', `/api/communications/campaigns/${campaign}/cancel`, {})).body.code).toBe('communications.campaign.not-in-progress')
    expect((await req('POST', `/api/communications/campaigns/${campaign}/unschedule`, {})).status).toBe(200)
    expect((await req('DELETE', `/api/communications/campaigns/${campaign}`, {})).body.code).toBe('communications.campaign.not-deletable')

    expect((await req('POST', `/api/communications/campaigns/${campaign}/schedule`, { confirmed: true })).status).toBe(200)
    sent.length = 0
    await inJob(unit => startCampaign(unit.view(), campaign))
    await inJob(unit => prepareCampaign(unit.view(), { campaignId: campaign, cursor: null, seen: 0 }))
    expect((await req('POST', `/api/communications/campaigns/${campaign}/cancel`, {})).status).toBe(200)
    expect(await rows('SELECT state, reason FROM communications_campaign_recipients WHERE campaign_id = ?', campaign)).toEqual([{ state: 'excluded', reason: 'cancelled' }, { state: 'excluded', reason: 'cancelled' }])
    await runJobs()
    expect(mails.filter(m => m.subject.includes('Rehearsal'))).toHaveLength(0)
    expect((await req('GET', `/api/communications/campaigns/${campaign}`)).body).toMatchObject({ state: 'cancelled', excludedCount: 2 })
  })

  it('stops a tranche whose hand-over was under way when the cancel landed', async () => {
    const campaign = await draft(await team(await account('Pat', `pat${AT}@example.org`), await account('Quin', `quin${AT}@example.org`)))
    await req('PATCH', `/api/communications/campaigns/${campaign}`, words)
    expect((await req('POST', `/api/communications/campaigns/${campaign}/schedule`, { confirmed: true })).status).toBe(200)
    sent.length = 0
    await inJob(unit => startCampaign(unit.view(), campaign))
    await inJob(unit => prepareCampaign(unit.view(), { campaignId: campaign, cursor: null, seen: 0 }))
    await rows('UPDATE communications_campaign_recipients SET tranche_no = 1 WHERE id = (SELECT max(id) FROM communications_campaign_recipients WHERE campaign_id = ?)', campaign)
    await inContext(async () => {
      const unit = createUnit()
      await handOver(unit.view(), { campaignId: campaign, tranche: 0 })
      expect((await req('POST', `/api/communications/campaigns/${campaign}/cancel`, {})).status).toBe(200)
      await expect(unit.commit()).rejects.toThrow()
    }, { kind: 'job' })
    await runJobs()
    expect(mails.filter(m => m.subject.includes('Rehearsal'))).toHaveLength(0)
    expect((await req('GET', `/api/communications/campaigns/${campaign}`)).body).toMatchObject({ state: 'cancelled', handedCount: 0, excludedCount: 2 })
  })
})

describe('a test send (COM-13)', () => {
  it('goes to the person pressing the button only, marked as a test, and never counts in the results', async () => {
    const campaign = await draft(await team(await account('Fay', `fay${AT}@example.org`)))
    await req('PATCH', `/api/communications/campaigns/${campaign}`, words)
    expect((await req('POST', `/api/communications/campaigns/${campaign}/test`, {})).status).toBe(200)
    await runJobs()
    expect(mails.filter(m => m.subject.includes('Rehearsal')).map(m => [m.to, m.subject])).toEqual([[`sam${AT}@example.org`, 'Test: Rehearsal moved, Sam']])
    expect((await req('GET', `/api/communications/campaigns/${campaign}/results`)).body.deliveries).toEqual({})
  })
})

describe('the image block (part 3, "Content")', () => {
  async function uploaded(campaign: string, altText: string | null): Promise<string> {
    const id = newId('fil')
    await rows(`INSERT INTO core_files (id, object_key, owner_type, owner_id, slot, sort, text_class, media_type, byte_size, sha256, access, state, alt_text, created_at)
      VALUES (?, ?, 'communications.campaign', ?, 'communications.campaign-image', 0, 'public', 'image/png', 3, 'x', 'public', 'ready', ?, 0)`, id, `files/${id}`, campaign, altText)
    return id
  }

  it('draws a described image added to the draft, and refuses one that is not the notice\'s own', async () => {
    const campaign = await draft(await team(await account('Ivy', `ivy${AT}@example.org`)))
    const bare = await uploaded(campaign, null)
    expect((await req('POST', `/api/communications/campaigns/${campaign}/images`, { fileId: bare })).body.code).toBe('core.files.alt-text-required')
    const photo = await uploaded(campaign, 'The cast on stage')
    const added = await req('POST', `/api/communications/campaigns/${campaign}/images`, { fileId: photo })
    expect(added.body).toEqual({ line: `::image ${photo}` })

    const other = await uploaded(await draft(await team(await account('Oz', `oz${AT}@example.org`))), 'Not this one')
    await req('PATCH', `/api/communications/campaigns/${campaign}`, { ...words, body: `${words.body}\n\n::image ${other}` })
    expect((await req('GET', `/api/communications/campaigns/${campaign}/preview`)).body.problems).toEqual(['image'])
    expect((await req('POST', `/api/communications/campaigns/${campaign}/test`, {})).status).toBe(422)

    await req('PATCH', `/api/communications/campaigns/${campaign}`, { ...words, body: `Above.\n${added.body.line}\nBelow.` })
    const preview = (await req('GET', `/api/communications/campaigns/${campaign}/preview`)).body
    expect(preview.problems).toEqual([])
    expect(preview.html).toContain(`<img src="https://theatre.example.org/files/${photo}" alt="The cast on stage"`)
    expect(preview.text).toContain('Above.\n\n[The cast on stage]\n\nBelow.')

    expect((await req('POST', `/api/communications/campaigns/${campaign}/test`, {})).status).toBe(200)
    await runJobs()
    expect(mails.at(-1)!.html).toContain(`/files/${photo}`)
    const schedule = await req('POST', `/api/communications/campaigns/${campaign}/schedule`, { confirmed: true })
    expect(schedule.status, JSON.stringify(schedule.body)).toBe(200)
    const late = await uploaded(campaign, 'Too late')
    expect((await req('POST', `/api/communications/campaigns/${campaign}/images`, { fileId: late })).body.code).toBe('communications.campaign.frozen')
  })
})

describe('switching the module off (COM-24)', () => {
  it('stops its screens and its scheduled work, keeps a scheduled notice, and picks it up again once on', async () => {
    const campaign = await draft(await team(await account('Kit', `kit${AT}@example.org`)))
    await req('PATCH', `/api/communications/campaigns/${campaign}`, words)
    expect((await req('POST', `/api/communications/campaigns/${campaign}/schedule`, { confirmed: true })).status).toBe(200)
    await setModule('communications', false)
    try {
      expect((await req('GET', `/api/communications/campaigns/${campaign}`)).status).toBe(404)
      const queued = await inContext(() => runScheduler(Date.now() + 10 * 60_000))
      expect(queued.filter(task => task.startsWith('communications.'))).toEqual([])
      expect(await rows('SELECT state FROM communications_campaigns WHERE id = ?', campaign)).toEqual([{ state: 'scheduled' }])
    }
    finally {
      await setModule('communications', true)
    }
    expect((await req('GET', `/api/communications/campaigns/${campaign}`)).body).toMatchObject({ id: campaign, state: 'scheduled' })
    expect(await inContext(() => runScheduler(Date.now() + 20 * 60_000))).toContain('communications.start-due')
  })
})
