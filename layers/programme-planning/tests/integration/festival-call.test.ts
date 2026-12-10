// UI/UX pass 3 (PP-42, PP-43, CO-51, CO-53): a festival call asks for the act's company, acceptance finds or makes
// that company rather than one in the applicant's name, and My entries links the accepted entry to its engagement.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId } from '#kit'
import { call, deliver, inContext, keptOff, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import { account } from '../../../forms/tests/integration/stage'
import festivalCall from '../../server/contributions/forms.template/festival-call'
import mineGet from '../../server/api/programme-planning/mine.get'
import { season } from './stage'
import { attached, board, decider, entryOf, proposed, proposer, readyCalls, versionOf } from './calls'

const app = server({ 'GET /api/programme-planning/mine': mineGet })
const mine = async (actor: ReturnType<typeof person>) => (await (await call(app, 'GET', '/api/programme-planning/mine', { actor, headers: { 'idempotency-key': newId('req') } })).json() as any).entries

beforeAll(async () => {
  await readyCalls()
  for (const id of ['finance', 'payments', 'companies', 'festival']) await setModule(id, true)
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.site.origin', 'https://theatre.example', { reason: 'test', confirm: true })
    await unit.commit()
  })
})

async function festivalSeason() {
  const s = await season()
  await rows('INSERT INTO festival_festivals (id, season_id, created_at, updated_at) VALUES (?, ?, 0, 0)', newId('fvl'), s.id)
  return s
}
async function acceptedFor(company: string | null, who = proposer) {
  const at = await attached((await festivalSeason()).id, { template: festivalCall.key })
  const entry = await entryOf(await proposed(at, who, company ? { company } : {}))
  expect((await board(decider, entry.plan_id, entry.id, 'accept', await versionOf(entry.plan_id))).status).toBe(200)
  await deliver()
  const [engagement] = await rows<{ id: string, company: string }>(`SELECT g.id, c.name AS company FROM companies_engagements g JOIN companies_companies c ON c.id = g.company_id
    WHERE g.source_ref = ?`, `programme-planning:entry:${entry.id}`)
  return { entry, engagement: engagement! }
}

describe('the company an act applies for (PP-42, CO-51)', () => {
  it.skipIf(keptOff('companies'))('makes the company the proposal named, with the applicant as its contact', async () => {
    const { engagement } = await acceptedFor('Warwick Revue Society')
    expect(engagement.company).toBe('Warwick Revue Society')
    expect(await rows(`SELECT k.is_primary FROM companies_contacts k JOIN companies_engagements g ON g.company_id = k.company_id
      WHERE g.id = ? AND k.account_id = ?`, engagement.id, proposer.accountId)).toEqual([{ is_primary: 1 }])
  })

  it.skipIf(keptOff('companies'))('finds a company of that name without making the applicant its contact, and uses the applicant\'s name only when left blank', async () => {
    const companyId = newId('cpy')
    const contact = person([], { name: 'Prue Primary' })
    await account(contact)
    await rows('INSERT INTO companies_companies (id, name, created_at, updated_at) VALUES (?, \'Freshblood New Writing\', 0, 0)', companyId)
    await rows('INSERT INTO companies_contacts (id, company_id, account_id, is_primary, receives, created_at, updated_at) VALUES (?, ?, ?, 1, \'[]\', 0, 0)', newId('cpc'), companyId, contact.accountId)
    const applicant = person([], { name: 'Sam Society' })
    await account(applicant)
    const found = await acceptedFor('freshblood new writing', applicant)
    expect(found.engagement.company).toBe('Freshblood New Writing')
    // A company with contacts is linked, never joined by whoever typed its name (week review ruling 6).
    expect(await rows('SELECT account_id, is_primary FROM companies_contacts WHERE company_id = ? AND ended_at IS NULL ORDER BY is_primary DESC', companyId))
      .toEqual([{ account_id: contact.accountId, is_primary: 1 }])

    const empty = newId('cpy')
    await rows('INSERT INTO companies_companies (id, name, created_at, updated_at) VALUES (?, \'Quiet Hours Collective\', 0, 0)', empty)
    const founder = person([], { name: 'Fay Founder' })
    await account(founder)
    expect((await acceptedFor('Quiet Hours Collective', founder)).engagement.company).toBe('Quiet Hours Collective')
    expect(await rows('SELECT account_id, is_primary FROM companies_contacts WHERE company_id = ? AND ended_at IS NULL', empty)).toEqual([{ account_id: founder.accountId, is_primary: 1 }])

    const solo = person([], { name: 'Jo Solo' })
    await account(solo)
    expect((await acceptedFor(null, solo)).engagement.company).toBe('Jo Solo')
  })
})

describe('an accepted entry links to its engagement (PP-43)', () => {
  it.skipIf(keptOff('companies'))('offers "Manage your visit" to a contact of the company, and nothing to anybody else', async () => {
    const applicant = person([], { name: 'Lin Link' })
    await account(applicant)
    const { entry, engagement } = await acceptedFor('The Link Players', applicant)
    expect((await mine(applicant)).find((e: any) => e.id === entry.id).links).toEqual([{ to: `/account/companies/${engagement.id}`, labelKey: 'companies.entry-links.visit' }])
    await rows('UPDATE companies_contacts SET ended_at = 1 WHERE account_id = ?', applicant.accountId)
    expect((await mine(applicant)).find((e: any) => e.id === entry.id).links).toEqual([])
  })
})
