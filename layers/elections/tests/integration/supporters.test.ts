// EL-13 (N4, N5): a nominee asks members by address to propose and second them; each answers for
// themselves, meeting the electorate when they confirm, and the nomination submits once it has enough.
import { afterEach, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId } from '#kit'
import { env, inContext, rows } from '../../../../tests/integration/helpers'
import answersWaiting from '../../server/contributions/core.count/answers-waiting'
import { at, cast, DAY, member, NOW, req, run, someone, useStage } from './stage'
import type { Actor } from './stage'

useStage()

async function withAddress(actor: Actor, address: string): Promise<Actor> {
  await env.DB.prepare('INSERT INTO core_account_emails (id, account_id, address, verified_at, added_by, created_at) VALUES (?, ?, ?, ?, \'self\', ?)')
    .bind(newId('aem'), actor.accountId, address, NOW, NOW).run()
  return actor
}
async function supportsPerPerson(n: number): Promise<void> {
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'elections.nominations.supports-per-person', n, { reason: 'test', confirm: true })
    await unit.commit()
  })
}
/** Nominations open for one seat contest needing the given supporters; a member stands and awaits support. */
async function standing(needs: { proposersNeeded: number, secondersNeeded: number }): Promise<{ contest: string, nominee: Actor, nomination: string }> {
  at(0)
  const id = (await req('POST', '/api/elections', { title: 'Committee', nominationsOpenAt: NOW + 8 * DAY, nominationsCloseAt: NOW + 15 * DAY, votingOpensAt: NOW + 16 * DAY, votingClosesAt: NOW + 18 * DAY })).body.id as string
  const contest = (await req('POST', `/api/elections/${id}/contests`, { candidateRefs: [], kind: 'seats', title: 'Chair', method: 'plurality', ...needs })).body.id as string
  await req('POST', `/api/elections/${id}/officials`, { accountId: cast.officer.accountId, role: 'returning-officer' })
  await req('POST', `/api/elections/${id}/publish`, {}, cast.officer)
  at(8 * DAY + 60_000)
  await run()
  const nominee = await withAddress(await member('Nominee'), `nominee-${newId('xx')}@example.org`)
  const nomination = (await req('POST', `/api/elections/contests/${contest}/nominations`, { ballotName: 'Nina' }, nominee)).body.id as string
  return { contest, nominee, nomination }
}
const ask = (nomination: string, body: object, actor: Actor) => req('POST', `/api/elections/nominations/${nomination}/supporters`, body, actor)
const answer = (request: string, body: object, actor: Actor) => req('POST', `/api/elections/supporters/${request}/answer`, body, actor)
const addressed = async (name: string, entitled = true) => withAddress(entitled ? await member(name) : await someone(name), `${newId('ad')}@example.org`)
const addressOf = async (who: Actor) => (await rows<{ address: string }>('SELECT address FROM core_account_emails WHERE account_id = ?', who.accountId))[0]!.address

afterEach(() => supportsPerPerson(0))

describe('proposers and seconders (EL-13)', () => {
  it('asks each by address, each answers alone, and the nomination submits when it has enough', async () => {
    const { nominee, nomination } = await standing({ proposersNeeded: 1, secondersNeeded: 1 })
    const proposer = await addressed('Proposer')
    const seconder = await addressed('Seconder')
    const p = (await ask(nomination, { email: await addressOf(proposer), kind: 'proposer' }, nominee)).body.id as string
    const s = (await ask(nomination, { email: await addressOf(seconder), kind: 'seconder' }, nominee)).body.id as string
    const told = await rows<{ payload: string }>('SELECT payload FROM core_notifications WHERE account_id = ? AND type_key = \'elections.support-request\'', proposer.accountId)
    expect(JSON.parse(told[0]!.payload)).toMatchObject({ title: 'Committee', contest: 'Chair', nominee: 'Nina', role: 'propose', request: p })
    expect((await req('GET', `/api/elections/supporters/${p}`, undefined, proposer)).body).toMatchObject({ kind: 'proposer', state: 'requested', ballotName: 'Nina', contest: 'Chair', open: true })
    expect((await req('GET', `/api/elections/supporters/${p}`, undefined, seconder)).status).toBe(404)
    expect(await inContext(() => answersWaiting.value(proposer))).toBe(1)
    expect((await answer(p, { answer: 'accept' }, seconder)).status).toBe(404)
    expect((await answer(p, { answer: 'accept' }, proposer)).body).toEqual({ state: 'confirmed', nomination: 'awaiting-support' })
    expect(await inContext(() => answersWaiting.value(proposer))).toBe(0)
    expect((await answer(s, { answer: 'accept' }, seconder)).body).toEqual({ state: 'confirmed', nomination: 'submitted' })
    expect(await rows('SELECT state FROM elections_nominations WHERE id = ?', nomination)).toEqual([{ state: 'submitted' }])
    const mine = (await req('GET', '/api/elections/nominations/mine', undefined, nominee)).body.nominations[0]
    expect(mine.supporters).toEqual(expect.arrayContaining([{ id: p, kind: 'proposer', state: 'confirmed', name: 'Proposer' }, { id: s, kind: 'seconder', state: 'confirmed', name: 'Seconder' }]))
    expect((await answer(p, { answer: 'decline' }, proposer)).body.code).toBe('elections.support.answered')
  })

  it('refuses yourself, a kind not needed, the same person twice and a nomination not awaiting support', async () => {
    const { nominee, nomination } = await standing({ proposersNeeded: 2, secondersNeeded: 0 })
    const friend = await addressed('Friend')
    expect((await ask(nomination, { email: await addressOf(nominee), kind: 'proposer' }, nominee)).body.code).toBe('elections.support.self')
    expect((await ask(nomination, { email: await addressOf(friend), kind: 'seconder' }, nominee)).body.code).toBe('elections.support.not-needed')
    expect((await ask(nomination, { email: 'nobody@example.org', kind: 'proposer' }, nominee)).body.code).toBe('elections.nomination.no-such-person')
    const first = (await ask(nomination, { email: await addressOf(friend), kind: 'proposer' }, nominee)).body.id as string
    expect((await ask(nomination, { email: await addressOf(friend), kind: 'proposer' }, nominee)).body.code).toBe('elections.support.already')
    expect((await ask(nomination, { email: await addressOf(friend), kind: 'proposer' }, friend)).status).toBe(404)
    expect((await answer(first, { answer: 'decline' }, friend)).body).toEqual({ state: 'declined', nomination: 'awaiting-support' })
    expect((await ask(nomination, { email: await addressOf(friend), kind: 'proposer' }, nominee)).status).toBe(200)
    const plain = await standing({ proposersNeeded: 0, secondersNeeded: 0 })
    expect((await ask(plain.nomination, { email: await addressOf(friend), kind: 'proposer' }, plain.nominee)).body.code).toBe('elections.support.not-awaiting')
  })

  it('confirms only someone the electorate includes, within the supports one person may give', async () => {
    const a = await standing({ proposersNeeded: 1, secondersNeeded: 0 })
    const outsider = await addressed('Not a member', false)
    const asked = (await ask(a.nomination, { email: await addressOf(outsider), kind: 'proposer' }, a.nominee)).body.id as string
    expect((await answer(asked, { answer: 'accept' }, outsider)).body.code).toBe('elections.not-entitled')
    await supportsPerPerson(1)
    const keen = await addressed('Keen')
    const second = await req('POST', `/api/elections/contests/${a.contest}/nominations`, { ballotName: 'Other' }, await withAddress(await member('Other'), `${newId('ot')}@example.org`))
    const other = await rows<{ account_id: string }>('SELECT account_id FROM elections_nominations WHERE id = ?', second.body.id)
    const otherNominee = { ...a.nominee, accountId: other[0]!.account_id, name: 'Other' }
    const one = (await ask(a.nomination, { email: await addressOf(keen), kind: 'proposer' }, a.nominee)).body.id as string
    const two = (await ask(second.body.id, { email: await addressOf(keen), kind: 'proposer' }, otherNominee)).body.id as string
    expect((await answer(one, { answer: 'accept' }, keen)).body.nomination).toBe('submitted')
    expect((await answer(two, { answer: 'accept' }, keen)).body.code).toBe('elections.support.limit')
  })
})
