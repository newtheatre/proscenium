// The access scheme (ID-38 to ID-44).
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { fact, requirements } from '#kit'
import { createUnit } from '#kit/unit'
import { Browser, deliver, env, grantDirectly, leaveIdentity, reset, setSetting, clearSetting, staff, useIdentity } from './helpers'
import { inContext, rows, setModule } from '../../../../../tests/integration/helpers'
import { setMailer, useMailer, type OutgoingEmail } from '../../../server/notifications/mailer'
import { countOf } from '../../../server/interface/counts'
import { accessNeedsFor, sweepAccessScheme } from '../../../server/identity/access-scheme'
import { ensureVocabularies } from '../../../server/vocabularies/service'
import whatWouldHelp from '../../../../../migrations/20261123112235_access-what-would-help/migration.sql?raw'

const sent: OutgoingEmail[] = []

beforeAll(async () => {
  await useIdentity()
  const inner = useMailer()
  setMailer(async (email) => {
    sent.push(email)
    return inner(email)
  })
})
afterAll(leaveIdentity)
beforeEach(() => {
  reset()
  sent.length = 0
})

const to = (addressee: string) => sent.filter(e => e.to === addressee)

/** Somebody signed in, and the needs the form offers, keyed by their slug. */
async function applicant() {
  const { browser, device, accountId } = await staff()
  const [{ address: mine }] = await rows<{ address: string }>('SELECT address FROM core_account_emails WHERE account_id = ?', accountId)
  await browser.patch('/api/core/me', { name: 'Ada Applicant' })
  const form = (await browser.get('/api/core/me/access')).body
  const need = Object.fromEntries(form.needs.map((n: any) => [n.key, n.id])) as Record<string, string>
  await deliver()
  sent.length = 0
  return { browser, device, accountId, mine: mine!, need }
}

async function reviewer() {
  const desk = await staff()
  await grantDirectly(desk.accountId, ['core.access-scheme.review'])
  return desk
}

async function companionsAnswer(accountId: string) {
  return inContext(() => requirements.check({ accounts: [accountId], refs: ['core.access-scheme:companions'], whenUnavailable: 'not-met' }), { kind: 'person', accountId, assurance: 'strong' })
}

describe('applying (ID-38)', () => {
  it('offers the seeded needs, takes ticks with notes and companions, and tells the person', async () => {
    const { browser, accountId, mine, need } = await applicant()
    expect(Object.keys(need)).toEqual(expect.arrayContaining(['standing', 'level-access', 'essential-companion', 'wheelchair-transfers']))
    const sentForm = await browser.post('/api/core/me/access', { needs: [{ term: need['level-access'], note: 'Ramp at the side door, please' }, { term: need.crowds }], companions: 1 })
    expect(sentForm.status).toBe(200)
    expect(sentForm.body.status).toBe('submitted')
    await deliver()
    expect(to(mine).map(e => e.subject)).toEqual(['We have your application to the Access scheme'])
    expect(to(mine)[0]!.text).not.toMatch(/ramp|crowds|level/i)
    const mineNow = (await browser.get('/api/core/me/access')).body.application
    expect(mineNow).toMatchObject({ status: 'submitted', inForce: null, pending: { companions: 1 } })
    // Sealed: nothing readable is stored.
    const [row] = await rows<{ pending: string }>('SELECT pending FROM core_access_profiles WHERE account_id = ?', accountId)
    expect(row!.pending).not.toContain('Ramp')
    // One open application at a time.
    expect((await browser.post('/api/core/me/access', { needs: [{ term: need.standing }], companions: 0 })).body.code).toBe('core.access.open')
  })

  it('refuses a need not on the list, a long note and an empty form', async () => {
    const { browser, need } = await applicant()
    expect((await browser.post('/api/core/me/access', { needs: [{ term: 'trm_nonsense' }], companions: 0 })).body.code).toBe('core.access.unknown-need')
    expect((await browser.post('/api/core/me/access', { needs: [{ term: need.standing, note: 'x'.repeat(201) }], companions: 0 })).status).toBe(422)
    expect((await browser.post('/api/core/me/access', { needs: [], companions: 0 })).body.code).toBe('core.access.empty')
    await setSetting('core.access-scheme.allow-note', false)
    try {
      expect((await browser.post('/api/core/me/access', { needs: [{ term: need.standing, note: 'a note' }], companions: 0 })).body.code).toBe('core.access.notes-off')
    }
    finally {
      await clearSetting('core.access-scheme.allow-note')
    }
  })

  it('with the scheme off, the form answers as a missing page', async () => {
    const { browser, need } = await applicant()
    await setSetting('core.access-scheme.enabled', false)
    try {
      expect((await browser.get('/api/core/me/access')).body).toEqual({ enabled: false })
      expect((await browser.post('/api/core/me/access', { needs: [{ term: need.standing }], companions: 0 })).status).toBe(404)
    }
    finally {
      await clearSetting('core.access-scheme.enabled')
    }
  })
})

describe('reviewing (ID-40)', () => {
  it('the queue shows names and waits, never needs, to holders of core.access-scheme.read only', async () => {
    const { browser, accountId, need } = await applicant()
    await browser.post('/api/core/me/access', { needs: [{ term: need.distance, note: 'Short walks only' }], companions: 0 })
    const outsider = await staff()
    expect((await outsider.browser.get('/api/core/access-scheme')).status).toBe(403)
    const desk = await reviewer()
    const queue = (await desk.browser.get('/api/core/access-scheme')).body.rows
    const line = queue.find((a: any) => a.accountId === accountId)
    expect(line).toMatchObject({ name: 'Ada Applicant', change: false, overdue: false })
    expect(JSON.stringify(queue)).not.toContain('Short walks')
    // Opening one is recorded.
    const opened = await desk.browser.get(`/api/core/access-scheme/${accountId}`)
    expect(opened.body.application.pending.needs[0].note).toBe('Short walks only')
    expect(await rows('SELECT count(*) AS n FROM core_audit WHERE action = \'read\' AND record_id = ? AND actor_account_id = ?', accountId, desk.accountId)).toEqual([{ n: 1 }])
  })

  it('a reviewer cannot open or decide their own application', async () => {
    const desk = await reviewer()
    const form = (await desk.browser.get('/api/core/me/access')).body
    await desk.browser.post('/api/core/me/access', { needs: [{ term: form.needs[0].id }], companions: 0 })
    expect((await desk.browser.get(`/api/core/access-scheme/${desk.accountId}`)).body.code).toBe('core.access.own-record')
    expect((await desk.browser.post(`/api/core/access-scheme/${desk.accountId}/decision`, { action: 'accept' })).body.code).toBe('core.access.own-record')
  })

  it('counts waiting applications for a reviewer signed in without a passkey', async () => {
    const { browser, accountId, need } = await applicant()
    await browser.post('/api/core/me/access', { needs: [{ term: need.standing }], companions: 0 })
    const desk = await reviewer()
    const count = await inContext(() => countOf('core.access-scheme-waiting', { kind: 'person', accountId: desk.accountId, assurance: 'basic' }), { kind: 'person', accountId: desk.accountId, assurance: 'basic' })
    expect(count).toBeGreaterThanOrEqual(1)
    expect(accountId).not.toBe(desk.accountId)
  })

  it('an application waiting past reply-within is flagged in the queue and the reviewers are told once', async () => {
    const { browser, accountId, need } = await applicant()
    await browser.post('/api/core/me/access', { needs: [{ term: need.distance }], companions: 0 })
    const desk = await reviewer()
    const [{ address: desks }] = await rows<{ address: string }>('SELECT address FROM core_account_emails WHERE account_id = ?', desk.accountId)
    await deliver()
    sent.length = 0
    await env.DB.prepare('UPDATE core_access_profiles SET submitted_at = 1 WHERE account_id = ?').bind(accountId).run()
    const sweep = async () => {
      await inContext(async () => {
        const unit = createUnit()
        await sweepAccessScheme(unit)
        await unit.commit()
      })
      await deliver()
    }
    await sweep()
    await sweep()
    expect(to(desks!).map(e => e.subject)).toEqual(['Access scheme applications are waiting for review'])
    expect(to(desks!)[0]!.text).not.toContain('Ada')
    expect((await desk.browser.get('/api/core/access-scheme')).body.rows.find((a: any) => a.accountId === accountId)).toMatchObject({ overdue: true })
    const [row] = await rows<{ flagged_at: number | null }>('SELECT flagged_at FROM core_access_profiles WHERE account_id = ?', accountId)
    expect(row!.flagged_at).not.toBeNull()
  })

  it('the application page names the person, shows the history, and serves a person who has not applied', async () => {
    const { browser, accountId, need } = await applicant()
    const desk = await reviewer()
    const before = (await desk.browser.get(`/api/core/access-scheme/${accountId}`)).body
    expect(before).toMatchObject({ name: 'Ada Applicant', application: null, history: [] })
    expect(before.needs.length).toBeGreaterThan(0)
    await browser.post('/api/core/me/access', { needs: [{ term: need.distance }], companions: 0 })
    await desk.browser.post(`/api/core/access-scheme/${accountId}/decision`, { action: 'accept' })
    const after = (await desk.browser.get(`/api/core/access-scheme/${accountId}`)).body
    expect(after.application.status).toBe('accepted')
    expect(after.history.map((h: any) => h.event)).toEqual(['accept', 'applied-self'])
    expect(JSON.stringify(after.history)).not.toContain('distance')
  })

  it('asking for more needs a question, and the answer returns it to the queue', async () => {
    const { browser, accountId, mine, need } = await applicant()
    await browser.post('/api/core/me/access', { needs: [{ term: need.other }], companions: 0 })
    const desk = await reviewer()
    expect((await desk.browser.post(`/api/core/access-scheme/${accountId}/decision`, { action: 'ask', message: '' })).body.code).toBe('core.access.message-needed')
    await desk.browser.post(`/api/core/access-scheme/${accountId}/decision`, { action: 'ask', message: 'What would help on the night?' })
    await deliver()
    expect(to(mine).at(-1)!.subject).toBe('News about your application to the Access scheme')
    expect(to(mine).at(-1)!.text).not.toContain('What would help')
    expect((await browser.get('/api/core/me/access')).body.application).toMatchObject({ status: 'more-info', message: 'What would help on the night?' })
    await browser.post('/api/core/me/access', { needs: [{ term: need.other, note: 'A seat near the aisle' }], companions: 0 })
    expect((await browser.get('/api/core/me/access')).body.application.status).toBe('submitted')
  })

  it('answering a question sends a thank-you for the answer, shows it to the reviewer and keeps it out of what is accepted', async () => {
    const { browser, accountId, mine, need } = await applicant()
    await browser.post('/api/core/me/access', { needs: [{ term: need.other }], companions: 0 })
    const desk = await reviewer()
    await desk.browser.post(`/api/core/access-scheme/${accountId}/decision`, { action: 'ask', message: 'What would help on the night?' })
    await deliver()
    sent.length = 0
    const answered = await browser.post('/api/core/me/access', { needs: [{ term: need.other }], companions: 0, answer: 'A seat near the aisle' })
    expect(answered.status).toBe(200)
    await deliver()
    expect(to(mine).map(e => e.subject)).toEqual([expect.stringMatching(/^We have your answer: /)])
    expect((await desk.browser.get(`/api/core/access-scheme/${accountId}`)).body.application.pending).toMatchObject({ answer: 'A seat near the aisle' })
    await desk.browser.post(`/api/core/access-scheme/${accountId}/decision`, { action: 'accept' })
    const mineNow = (await browser.get('/api/core/me/access')).body.application
    expect(mineNow.status).toBe('accepted')
    expect(mineNow.inForce.answer).toBeUndefined()
  })

  it('accepting fewer companions needs a reason; accepted puts the person on the scheme', async () => {
    const { browser, accountId, need } = await applicant()
    await browser.post('/api/core/me/access', { needs: [{ term: need['essential-companion'] }], companions: 2 })
    // While it waits, the companions asked for count, flagged, as the wheelchair space does.
    expect((await companionsAnswer(accountId))[0]).toMatchObject({ verdict: 'met', quantity: 2, evidence: 'pending' })
    const desk = await reviewer()
    expect((await desk.browser.post(`/api/core/access-scheme/${accountId}/decision`, { action: 'accept', companions: 1 })).body.code).toBe('core.access.message-needed')
    expect((await desk.browser.post(`/api/core/access-scheme/${accountId}/decision`, { action: 'accept', companions: 1, message: 'One companion covers what you describe.' })).status).toBe(200)
    const app = (await browser.get('/api/core/me/access')).body.application
    expect(app).toMatchObject({ status: 'accepted', companions: 1, inForce: { companions: 1 }, pending: null })
    expect((await companionsAnswer(accountId))[0]).toMatchObject({ verdict: 'met', quantity: 1 })
    // The fact is true for the person, and has no holders to list.
    const actor = { kind: 'person' as const, accountId, assurance: 'strong' as const }
    expect(await inContext(() => fact('core.access-scheme', actor), actor)).toBe(true)
  })

  it('rejecting needs a message; the person may apply again', async () => {
    const { browser, accountId, need } = await applicant()
    await browser.post('/api/core/me/access', { needs: [{ term: need.standing }], companions: 0 })
    const desk = await reviewer()
    expect((await desk.browser.post(`/api/core/access-scheme/${accountId}/decision`, { action: 'reject', message: '' })).status).toBe(422)
    await desk.browser.post(`/api/core/access-scheme/${accountId}/decision`, { action: 'reject', message: 'Please talk to the box office.' })
    expect((await browser.get('/api/core/me/access')).body.application.status).toBe('rejected')
    expect((await browser.post('/api/core/me/access', { needs: [{ term: need.standing }], companions: 0 })).body.status).toBe('submitted')
  })
})

describe('verifying (ID-41)', () => {
  it('only an accepted application is verified; with the setting on, companions wait for it, and a new number needs seeing again', async () => {
    await setSetting('core.access-scheme.companions-need-verified', true)
    try {
      const { browser, accountId, need } = await applicant()
      await browser.post('/api/core/me/access', { needs: [{ term: need['essential-companion'] }], companions: 1 })
      const desk = await reviewer()
      expect((await desk.browser.put(`/api/core/access-scheme/${accountId}/verified`, { method: 'access-card' })).body.code).toBe('core.access.not-accepted')
      await desk.browser.post(`/api/core/access-scheme/${accountId}/decision`, { action: 'accept' })
      expect((await companionsAnswer(accountId))[0]!.verdict).toBe('not-met')
      await desk.browser.put(`/api/core/access-scheme/${accountId}/verified`, { method: 'access-card' })
      expect((await companionsAnswer(accountId))[0]).toMatchObject({ verdict: 'met', quantity: 1 })
      // A change waits for review; what was accepted, and verified, stays in force.
      await browser.post('/api/core/me/access', { needs: [{ term: need['essential-companion'] }], companions: 2 })
      expect((await browser.get('/api/core/me/access')).body.application).toMatchObject({ status: 'accepted', companions: 1, pending: { companions: 2 } })
      await desk.browser.post(`/api/core/access-scheme/${accountId}/decision`, { action: 'accept' })
      expect((await browser.get('/api/core/me/access')).body.application).toMatchObject({ verified: false, companions: 0 })
      // No card number or picture is kept: only what kind of evidence, sealed.
      const [row] = await rows<{ verified_method: string | null }>('SELECT verified_method FROM core_access_profiles WHERE account_id = ?', accountId)
      expect(row!.verified_method).toBeNull()
    }
    finally {
      await clearSetting('core.access-scheme.companions-need-verified')
    }
  })
})

describe('reading for a purpose (ID-39)', () => {
  it('answers only an accepted application, a purpose switched on and a reader with its ability, and records each read', async () => {
    const { browser, accountId, need } = await applicant()
    // The welfare purpose is a members' one: it is offered only with a standing.
    expect((await browser.get('/api/core/me/access')).body.sharing.map((p: any) => p.id)).not.toContain('core.welfare')
    await grantDirectly(accountId, ['core.account.search'])
    await browser.post('/api/core/me/access', { needs: [{ term: need.crowds, note: 'Quiet corner' }, { term: need.standing }], companions: 0 })
    const welfare = await staff()
    const read = () => welfare.browser.get(`/api/core/accounts/${accountId}/access-needs?purpose=core.welfare`)
    expect((await read()).status).toBe(403)
    await grantDirectly(welfare.accountId, ['core.access-profile.read'])
    // Waiting, not shared: the same empty answer either way.
    expect((await read()).body).toEqual({ shared: false })
    expect((await browser.get('/api/core/me/access')).body.sharing).toEqual([expect.objectContaining({ id: 'core.welfare', on: false })])
    await browser.put('/api/core/me/access/sharing', { purpose: 'core.welfare', on: true })
    expect((await read()).body).toEqual({ shared: false })
    const desk = await reviewer()
    await desk.browser.post(`/api/core/access-scheme/${accountId}/decision`, { action: 'accept' })
    const answer = (await read()).body
    expect(answer.shared).toBe(true)
    expect(answer.needs).toEqual(expect.arrayContaining([{ key: 'crowds', label: 'A calmer way in', note: 'Quiet corner' }, { key: 'standing', label: 'No queueing, and a seat while you wait' }]))
    // The person sees the read, with the purpose.
    const reads = (await browser.get('/api/core/me/access')).body.reads
    expect(reads.some((r: any) => r.purpose === 'core.welfare')).toBe(true)
    // A module calling the service for somebody without the purpose's ability gets nothing either.
    const outsider = await staff()
    expect(await inContext(async () => {
      const unit = createUnit()
      const found = await accessNeedsFor(unit, { kind: 'person', accountId: outsider.accountId, assurance: 'strong', reassertedAt: Date.now() }, accountId, 'core.welfare')
      await unit.commit()
      return found
    })).toBeNull()
    // Switching off stops reads at once.
    await browser.put('/api/core/me/access/sharing', { purpose: 'core.welfare', on: false })
    expect((await read()).body).toEqual({ shared: false })
  })
})

describe('the wheelchair question and the entries the form sets (ID-38)', () => {
  it('takes one wheelchair answer, refuses both, and adds the companion and "anything else" entries itself', async () => {
    const { browser, need } = await applicant()
    const both = await browser.post('/api/core/me/access', { needs: [{ term: need['wheelchair-stays'] }, { term: need['wheelchair-transfers'] }], companions: 0 })
    expect(both.body.code).toBe('core.access.wheelchair-both')
    // A wheelchair answer alone is enough to apply.
    expect((await browser.post('/api/core/me/access', { needs: [{ term: need['wheelchair-transfers'] }], companions: 1, other: 'A seat on the end of a row' })).status).toBe(200)
    const pending = (await browser.get('/api/core/me/access')).body.application.pending
    expect(pending.needs.map((n: any) => n.term)).toEqual([need['wheelchair-transfers'], need['essential-companion'], need.other])
    expect(pending.other).toBe('A seat on the end of a row')
  })

  it('offers each need as the help itself, with a plain description, under its heading', async () => {
    const { browser } = await applicant()
    const needs = (await browser.get('/api/core/me/access')).body.needs as { key: string, label: string, description: string | null, group: string | null }[]
    expect(needs.find(n => n.key === 'level-access')).toMatchObject({ label: 'A step-free route', description: expect.stringMatching(/without steps or stairs/), group: 'Getting in and out' })
    expect(needs.find(n => n.key === 'urgent-toilet')).toMatchObject({ label: 'An aisle seat near an exit', group: 'Your seat' })
    expect(needs.find(n => n.key === 'visual-information')).toMatchObject({ label: 'Captions, and things written down', group: 'Seeing and hearing the show' })
    expect(needs.every(n => n.description && n.group)).toBe(true)
  })

  it('offers the help added on 23 November 2026, and takes an assistance dog as an entry', async () => {
    const { browser, need } = await applicant()
    const needs = (await browser.get('/api/core/me/access')).body.needs as { key: string, group: string | null }[]
    expect(Object.fromEntries(needs.filter(n => ['meet-and-guide', 'emergency-help', 'near-stage', 'bsl', 'assistance-dog'].includes(n.key)).map(n => [n.key, n.group]))).toEqual({
      'meet-and-guide': 'Getting in and out',
      'emergency-help': 'Getting in and out',
      'near-stage': 'Your seat',
      'bsl': 'Seeing and hearing the show',
      'assistance-dog': 'More about your visit',
    })
    expect((await browser.post('/api/core/me/access', { needs: [{ term: need.bsl }, { term: need['assistance-dog'] }], companions: 0 })).status).toBe(200)
    const pending = (await browser.get('/api/core/me/access')).body.application.pending
    expect(pending.needs.map((n: any) => n.term)).toEqual([need.bsl, need['assistance-dog']])
  })

  it('makes a wheelchair user a holder of core.access-scheme:wheelchair, flagged as pending until the application is decided', async () => {
    const { browser, accountId, need } = await applicant()
    const wheelchair = () => inContext(() => requirements.check({ accounts: [accountId], refs: ['core.access-scheme:wheelchair'], whenUnavailable: 'not-met' }), { kind: 'person', accountId, assurance: 'strong' })
    expect((await wheelchair())[0]).toMatchObject({ verdict: 'not-met', help: '/account/access/apply' })
    await browser.post('/api/core/me/access', { needs: [{ term: need['wheelchair-stays'] }], companions: 0 })
    expect((await wheelchair())[0]).toMatchObject({ verdict: 'met', evidence: 'pending' })
    const desk = await reviewer()
    expect((await desk.browser.post(`/api/core/access-scheme/${accountId}/decision`, { action: 'accept' })).status).toBe(200)
    const accepted = (await wheelchair())[0]!
    expect(accepted.verdict).toBe('met')
    expect(accepted.evidence).toBeUndefined()
  })

  it('meets core.access-scheme:companions while the application waits, flagged as pending, as for the wheelchair space', async () => {
    const { browser, accountId, need } = await applicant()
    const companions = () => companionsAnswer(accountId)
    expect((await companions())[0]!.verdict).toBe('not-met')
    await browser.post('/api/core/me/access', { needs: [{ term: need['wheelchair-stays'] }], companions: 1 })
    expect((await companions())[0]).toMatchObject({ verdict: 'met', quantity: 1, evidence: 'pending' })
  })

  it('does not count someone who transfers out of their wheelchair', async () => {
    const { browser, accountId, need } = await applicant()
    await browser.post('/api/core/me/access', { needs: [{ term: need['wheelchair-transfers'] }], companions: 0 })
    const [answer] = await inContext(() => requirements.check({ accounts: [accountId], refs: ['core.access-scheme:wheelchair'], whenUnavailable: 'not-met' }), { kind: 'person', accountId, assurance: 'strong' })
    expect(answer!.verdict).toBe('not-met')
  })
})

describe('apply for someone from the list (ID-42)', () => {
  it('finds or makes the account and sends nothing, and says when they have applied already', async () => {
    const desk = await reviewer()
    const address = `caller-${Date.now()}@example.org`
    const made = await desk.browser.post('/api/core/access-scheme/people', { name: 'Cal Caller', address })
    expect(made.status).toBe(200)
    expect(made.body).toMatchObject({ applied: false })
    await deliver()
    expect(to(address)).toEqual([])
    const again = await desk.browser.post('/api/core/access-scheme/people', { name: 'Cal Caller', address })
    expect(again.body.accountId).toBe(made.body.accountId)
    const { need } = await applicant()
    expect((await desk.browser.post(`/api/core/access-scheme/${made.body.accountId}/application`, { needs: [{ term: need.standing }], companions: 0 })).status).toBe(200)
    expect((await desk.browser.post('/api/core/access-scheme/people', { name: 'Cal Caller', address })).body.applied).toBe(true)
    // Only reviewers may, and not for themselves.
    const outsider = await staff()
    expect((await outsider.browser.post('/api/core/access-scheme/people', { name: 'X', address })).status).toBe(403)
  })
})

describe('changing, confirming and leaving (ID-42, ID-44)', () => {
  it('staff apply on somebody\'s behalf, marked as made by staff, and the person is told', async () => {
    const { browser, accountId, mine, need } = await applicant()
    const desk = await reviewer()
    expect((await desk.browser.post(`/api/core/access-scheme/${accountId}/application`, { needs: [{ term: need.distance }], companions: 0 })).status).toBe(200)
    await deliver()
    expect(to(mine).map(e => e.subject)).toEqual(['We have your application to the Access scheme'])
    expect((await browser.get('/api/core/me/access')).body.application.submittedVia).toBe('staff')
    // Once another reviewer exists, the one who entered it does not decide it.
    const second = await reviewer()
    expect((await desk.browser.post(`/api/core/access-scheme/${accountId}/decision`, { action: 'accept' })).body.code).toBe('core.access.entered-by-you')
    expect((await second.browser.post(`/api/core/access-scheme/${accountId}/decision`, { action: 'accept' })).status).toBe(200)
  })

  it('invite to apply emails a single-use link that signs the person in and opens the form', async () => {
    const desk = await reviewer()
    const invited = `invitee-${Date.now()}@example.org`
    const answer = await desk.browser.post('/api/core/access-scheme/invitations', { name: 'Ivy Invitee', address: invited })
    expect(answer.status).toBe(200)
    await deliver()
    const email = to(invited).at(-1)!
    expect(email.subject).toBe('Apply to the Access scheme at The Test Theatre')
    const token = /\/sign-in\/link#([\w-]+)/.exec(email.text)![1]!
    const browser = new Browser()
    const used = await browser.post('/api/core/sign-in/link', { token })
    expect(used.status).toBe(200)
    expect(used.body.next).toBe('/account/access/apply')
    expect((await browser.get('/api/core/me')).body.account.id).toBe(answer.body.accountId)
    // Once only, and never stored in clear.
    expect((await new Browser().post('/api/core/sign-in/link', { token })).body.code).toBe('core.sign-in.link-used')
    expect(await rows('SELECT count(*) AS n FROM core_notifications WHERE payload LIKE ?', `%${token}%`)).toEqual([{ n: 0 }])
  })

  it('leaving deletes the application and the sharing choices', async () => {
    const { browser, accountId, need } = await applicant()
    await grantDirectly(accountId, ['core.account.search'])
    await browser.post('/api/core/me/access', { needs: [{ term: need.distance }], companions: 0 })
    await browser.put('/api/core/me/access/sharing', { purpose: 'core.welfare', on: true })
    expect((await browser.delete('/api/core/me/access')).status).toBe(200)
    expect(await rows('SELECT count(*) AS n FROM core_access_profiles WHERE account_id = ?', accountId)).toEqual([{ n: 0 }])
    expect(await rows('SELECT count(*) AS n FROM core_access_shares WHERE account_id = ?', accountId)).toEqual([{ n: 0 }])
  })

  it('past the review date the person is asked twice, then the application goes to the queue and stays in force', async () => {
    const { browser, accountId, mine, need } = await applicant()
    await browser.post('/api/core/me/access', { needs: [{ term: need.distance }], companions: 1 })
    const desk = await reviewer()
    await desk.browser.post(`/api/core/access-scheme/${accountId}/decision`, { action: 'accept' })
    await deliver()
    sent.length = 0
    const sweep = async () => {
      await env.DB.prepare('UPDATE core_access_profiles SET review_due = 1 WHERE account_id = ?').bind(accountId).run()
      await inContext(async () => {
        const unit = createUnit()
        await sweepAccessScheme(unit)
        await unit.commit()
      })
      await deliver()
    }
    await sweep()
    await sweep()
    expect(to(mine).map(e => e.subject)).toEqual(['Are your details for the Access scheme still right?', 'Are your details for the Access scheme still right?'])
    await sweep()
    expect((await desk.browser.get('/api/core/access-scheme')).body.rows.find((a: any) => a.accountId === accountId)).toMatchObject({ change: true })
    expect((await companionsAnswer(accountId))[0]).toMatchObject({ verdict: 'met', quantity: 1 })
    // Confirming resets the date.
    await env.DB.prepare('UPDATE core_access_profiles SET pending = NULL WHERE account_id = ?').bind(accountId).run()
    expect((await browser.post('/api/core/me/access/confirm')).status).toBe(200)
    const [row] = await rows<{ review_due: number, reminders: number }>('SELECT review_due, reminders FROM core_access_profiles WHERE account_id = ?', accountId)
    expect(row!.reminders).toBe(0)
    expect(row!.review_due).toBeGreaterThan(Date.now() + 364 * 86400_000)
  })

  it('asks everyone whose review is due in one sweep, however many', async () => {
    const { browser, accountId, need } = await applicant()
    await browser.post('/api/core/me/access', { needs: [{ term: need.distance }], companions: 0 })
    await (await reviewer()).browser.post(`/api/core/access-scheme/${accountId}/decision`, { action: 'accept' })
    const columns = (await rows<{ name: string }>('SELECT name FROM pragma_table_info(\'core_access_profiles\')')).map(c => c.name)
    const others = Array.from({ length: 29 }, (_, i) => `acc_sweepmany${String(i).padStart(13, '0')}`)
    for (const other of others) {
      await env.DB.prepare('INSERT INTO core_accounts (id, name, origin, created_at) VALUES (?, \'Sam Sweep\', \'self\', 0)').bind(other).run()
      await env.DB.prepare(`INSERT INTO core_access_profiles (${columns.join(', ')}) SELECT ${columns.map(c => (c === 'account_id' ? '?' : c)).join(', ')} FROM core_access_profiles WHERE account_id = ?`).bind(other, accountId).run()
    }
    const everyone = [accountId, ...others]
    await env.DB.prepare('UPDATE core_access_profiles SET review_due = 1 WHERE account_id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(everyone)).run()
    await inContext(async () => {
      const unit = createUnit()
      await sweepAccessScheme(unit)
      await unit.commit()
    })
    const asked = await rows<{ n: number }>('SELECT count(DISTINCT account_id) AS n FROM core_notifications WHERE type_key = \'core.access-review-due\' AND account_id IN (SELECT value FROM json_each(?))', JSON.stringify(everyone))
    expect(asked[0]!.n).toBe(everyone.length)
    expect(await rows('SELECT DISTINCT reminders FROM core_access_profiles WHERE account_id IN (SELECT value FROM json_each(?))', JSON.stringify(everyone))).toEqual([{ reminders: 1 }])
  })

  it('a rejected application is deleted after keep-rejected', async () => {
    const { browser, accountId, need } = await applicant()
    await browser.post('/api/core/me/access', { needs: [{ term: need.distance }], companions: 0 })
    const desk = await reviewer()
    await desk.browser.post(`/api/core/access-scheme/${accountId}/decision`, { action: 'reject', message: 'Not this time.' })
    await env.DB.prepare('UPDATE core_access_profiles SET decided_at = 1 WHERE account_id = ?').bind(accountId).run()
    await inContext(async () => {
      const unit = createUnit()
      await sweepAccessScheme(unit)
      await unit.commit()
    })
    expect(await rows('SELECT count(*) AS n FROM core_access_profiles WHERE account_id = ?', accountId)).toEqual([{ n: 0 }])
  })
})

describe('switching on-the-night sharing on for people already on the scheme', () => {
  const PURPOSE = 'box-office.on-the-night'
  const SUBJECT = 'The duty manager can now see the help you need'

  beforeEach(async () => {
    await env.DB.prepare('DELETE FROM core_module_defaults').run()
    // A site past setup, with box office on.
    const [owner] = await rows<{ id: string }>('SELECT id FROM core_roles WHERE key = \'owner\'')
    const { accountId } = await staff()
    await grantDirectly(accountId, [], owner ? { roleId: owner.id } : { roleKey: 'owner' })
    await setModule('box-office', true)
  })
  afterEach(() => setModule('box-office', false))

  const runTask = async () => {
    const task = (await import('../../../server/tasks/module-defaults')).default
    await inContext(() => (task as unknown as () => Promise<void>)(), { kind: 'job' })
  }
  const shared = async (accountId: string) => (await rows('SELECT 1 AS n FROM core_access_shares WHERE account_id = ? AND purpose = ?', accountId, PURPOSE)).length > 0

  /** Somebody accepted on the scheme before the purpose shipped: no choice recorded for it. */
  async function memberFromBefore() {
    const person = await applicant()
    await person.browser.post('/api/core/me/access', { needs: [{ term: person.need.crowds, note: 'Quiet corner' }], companions: 0 })
    const desk = await reviewer()
    expect((await desk.browser.post(`/api/core/access-scheme/${person.accountId}/decision`, { action: 'accept' })).status).toBe(200)
    await env.DB.prepare('DELETE FROM core_access_shares WHERE account_id = ? AND purpose = ?').bind(person.accountId, PURPOSE).run()
    await deliver()
    sent.length = 0
    return person
  }

  it('switches it on for a member with no choice, through the audited write, and emails them once', async () => {
    const { browser, accountId, mine } = await memberFromBefore()
    await setSetting('core.site.origin', 'https://theatre.example.org')
    try {
      await runTask()
      await deliver()
    }
    finally {
      await clearSetting('core.site.origin')
    }
    expect(await shared(accountId)).toBe(true)
    const [audit] = await rows<{ detail: string }>('SELECT detail FROM core_audit WHERE record_type = \'core.account\' AND record_id = ? AND json_extract(detail, \'$.accessShare\') = ?', accountId, PURPOSE)
    expect(JSON.parse(audit!.detail)).toMatchObject({ accessShare: PURPOSE, on: true, onForExisting: true })
    expect(to(mine).map(e => e.subject)).toEqual([SUBJECT])
    expect(to(mine)[0]!.text).toMatch(/switch it off at any time/)
    // The button to My account, where the switch is (EM-1).
    expect(to(mine)[0]!.html).toContain('href="https://theatre.example.org/account/access"')
    expect(to(mine)[0]!.html).toContain('>Open my account</a>')
    expect(to(mine)[0]!.text).toContain('Open my account: https://theatre.example.org/account/access')
    expect(to(mine)[0]!.text).not.toMatch(/crowds|quiet corner/i)
    expect(await rows('SELECT kind, key FROM core_module_defaults WHERE module_id = \'box-office\' AND kind = \'purpose\'')).toEqual([{ kind: 'purpose', key: PURPOSE }])
    // The person sees it on, and can switch it off.
    expect((await browser.get('/api/core/me/access')).body.sharing).toEqual(expect.arrayContaining([expect.objectContaining({ id: PURPOSE, on: true, fixed: false })]))
    expect((await browser.put('/api/core/me/access/sharing', { purpose: PURPOSE, on: false })).status).toBe(200)
    expect(await shared(accountId)).toBe(false)
  })

  it('leaves alone a member who switched it off', async () => {
    const { browser, accountId, mine } = await memberFromBefore()
    await browser.put('/api/core/me/access/sharing', { purpose: PURPOSE, on: true })
    await browser.put('/api/core/me/access/sharing', { purpose: PURPOSE, on: false })
    await runTask()
    expect(await shared(accountId)).toBe(false)
    await deliver()
    expect(to(mine)).toEqual([])
  })

  it('running again does nothing, even for a member it reached who has since switched it off', async () => {
    const first = await memberFromBefore()
    await runTask()
    await deliver()
    expect(to(first.mine).map(e => e.subject)).toEqual([SUBJECT])
    await first.browser.put('/api/core/me/access/sharing', { purpose: PURPOSE, on: false })
    // Somebody accepted without the share after the run (as if added by hand) is not reached either: it ran once.
    const later = await memberFromBefore()
    await runTask()
    await runTask()
    expect(await shared(first.accountId)).toBe(false)
    expect(await shared(later.accountId)).toBe(false)
    await deliver()
    expect(to(first.mine)).toEqual([])
    expect(to(later.mine)).toEqual([])
  })

  it('leaves alone people not on the scheme, waiting on it, or whose account is locked', async () => {
    const outsider = await applicant()
    const waiting = await applicant()
    await waiting.browser.post('/api/core/me/access', { needs: [{ term: waiting.need.standing }], companions: 0 })
    await env.DB.prepare('DELETE FROM core_access_shares WHERE account_id = ?').bind(waiting.accountId).run()
    const locked = await memberFromBefore()
    await env.DB.prepare('UPDATE core_accounts SET disabled_at = ?, disabled_reason = \'security\' WHERE id = ?').bind(Date.now(), locked.accountId).run()
    await runTask()
    for (const person of [outsider, waiting, locked]) expect(await shared(person.accountId)).toBe(false)
    await deliver()
    for (const person of [outsider, waiting, locked]) expect(to(person.mine)).toEqual([])
  })
})

describe('asking what would help (Matt, 23 November 2026)', () => {
  const NEW = ['meet-and-guide', 'emergency-help', 'near-stage', 'bsl', 'assistance-dog']
  const OLD: Record<string, string> = { 'standing': 'Standing or queueing', 'crowds': 'Crowds and busy spaces', 'level-access': 'Steps and stairs', 'distance': 'Walking distances', 'urgent-toilet': 'Getting to a toilet quickly', 'visual-information': 'Hearing what is said', 'audible-information': 'Seeing or reading information' }
  const labels = async () => Object.fromEntries((await rows<{ slug: string, label: string }>("SELECT slug, label FROM core_terms WHERE vocabulary_key = 'core.access-need'")).map(r => [r.slug, r.label]))

  it('reaches a site made before: unrenamed entries take the new words, and the list gains its headings and the new entries', async () => {
    await inContext(() => ensureVocabularies())
    // The list as the first release left it, with one entry the theatre renamed itself.
    await rows("UPDATE core_terms SET group_id = NULL WHERE vocabulary_key = 'core.access-need'")
    await rows("DELETE FROM core_term_groups WHERE vocabulary_key = 'core.access-need'")
    await rows(`DELETE FROM core_terms WHERE vocabulary_key = 'core.access-need' AND slug IN (${NEW.map(() => '?').join(', ')})`, ...NEW)
    for (const [slug, label] of Object.entries(OLD)) await rows("UPDATE core_terms SET label = ? WHERE vocabulary_key = 'core.access-need' AND slug = ?", slug === 'crowds' ? 'Busy foyers' : label, slug)
    await rows("UPDATE core_vocabularies SET grouped = 0 WHERE key = 'core.access-need'")
    const run = () => env.DB.batch(whatWouldHelp.split('--> statement-breakpoint').slice(1).map(s => env.DB.prepare(s)))
    await run()
    await run()
    await inContext(() => ensureVocabularies())
    const after = await labels()
    expect(after).toMatchObject({ 'standing': 'No queueing, and a seat while you wait', 'level-access': 'A step-free route', 'urgent-toilet': 'An aisle seat near an exit', 'visual-information': 'Captions, and things written down', 'crowds': 'Busy foyers' })
    for (const slug of NEW) expect(after[slug]).toBeTruthy()
    const groups = await rows<{ label: string }>("SELECT label FROM core_term_groups WHERE vocabulary_key = 'core.access-need' ORDER BY sort")
    expect(groups.map(g => g.label)).toEqual(['Getting in and out', 'Your seat', 'Seeing and hearing the show', 'More about your visit'])
    expect(await rows("SELECT 1 FROM core_terms WHERE vocabulary_key = 'core.access-need' AND group_id IS NULL")).toEqual([])
    await rows("UPDATE core_terms SET label = 'A calmer way in' WHERE vocabulary_key = 'core.access-need' AND slug = 'crowds'")
  })

  it('points out entries added since somebody applied, until they choose them or say none helps', async () => {
    const { browser, accountId, need } = await applicant()
    await browser.post('/api/core/me/access', { needs: [{ term: need.standing }], companions: 0 })
    const desk = await reviewer()
    await desk.browser.post(`/api/core/access-scheme/${accountId}/decision`, { action: 'accept' })
    const fresh = async () => (await browser.get('/api/core/me/access')).body.application.newOptions.map((o: any) => o.label)
    expect(await fresh()).toEqual([])
    const [{ at }] = await rows<{ at: number }>('SELECT submitted_at AS at FROM core_access_profiles WHERE account_id = ?', accountId) as [{ at: number }]
    const arrive = (slugs: string[], when: number) => rows(`UPDATE core_terms SET created_at = ? WHERE vocabulary_key = 'core.access-need' AND slug IN (${slugs.map(() => '?').join(', ')})`, when, ...slugs)
    try {
      // The entries the form sets itself are never pointed out.
      await arrive(['near-stage', 'bsl', 'other'], at + 1)
      expect(await fresh()).toEqual(['A seat near the stage', 'BSL interpretation'])
      expect((await browser.post('/api/core/me/access/options-seen', {})).status).toBe(200)
      expect(await fresh()).toEqual([])
      await arrive(['meet-and-guide'], Date.now() + 60_000)
      expect(await fresh()).toEqual(['Someone to meet you'])
      await browser.post('/api/core/me/access', { needs: [{ term: need.standing }, { term: need['meet-and-guide'] }], companions: 0 })
      expect(await fresh()).toEqual([])
    }
    finally {
      await arrive(['near-stage', 'bsl', 'other', 'meet-and-guide'], 0)
    }
  })
})
