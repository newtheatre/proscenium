// CO-13 and rule E2: one accepted entry, delivered twice, makes one confirmed engagement with the
// applicant as primary; a festival's season makes an act; an entry with no company or applicant makes none.
import { beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId } from '#kit'
import { deliver, env, inContext, keptOff, rows, setModule } from '../../../../tests/integration/helpers'

beforeAll(async () => {
  for (const id of ['finance', 'payments', 'companies', 'programme-planning']) await setModule(id, true)
  // The welcome a new contact is sent carries a link, which a listener can build only from the recorded address.
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), 'core.site.origin', 'https://theatre.example', { reason: 'test', confirm: true })
    await unit.commit()
  })
})

async function season(festival = false): Promise<string> {
  const id = newId('sea')
  await rows('INSERT INTO core_seasons (id, slug, name, starts_on, ends_on, state, created_at) VALUES (?, ?, ?, \'2027-06-01\', \'2027-06-30\', \'draft\', 0)', id, `from-entry-${id}`, `From entry ${id}`)
  if (festival) await rows('INSERT INTO festival_festivals (id, season_id, created_at, updated_at) VALUES (?, ?, 0, 0)', newId('fvl'), id)
  return id
}

async function production(seasonId: string, title: string): Promise<string> {
  const id = newId('prd')
  await env.DB.prepare('INSERT INTO core_productions (id, slug, title, kind, season_id, running_minutes, state, listed, credits_public, interval_count, advisories_confirmed_none, created_at) VALUES (?, ?, ?, \'visiting\', ?, 60, \'draft\', 1, 1, 0, 0, 0)')
    .bind(id, id, title, seasonId).run()
  return id
}

async function applicant(name: string): Promise<string> {
  const id = newId('acc')
  await rows('INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, \'self\', 0, 0)', id, name)
  return id
}

async function accepted(payload: { seasonId: string, productionId: string, applicantAccountId: string | null, companyId?: string | null }, entryId = newId('ppen')): Promise<string> {
  await inContext(async () => {
    const unit = createUnit()
    unit.announce('programme-planning.entry.accepted', { entryId, companyId: null, rightsStatus: 'unknown', ...payload }, { record: ['programme-planning.entry', entryId] })
    await unit.commit()
  })
  expect(await deliver()).toContain('done')
  return entryId
}

describe('an accepted entry opens an engagement (CO-13, E2)', () => {
  it('uses the one company the applicant already acts for, instead of making one in their name', async () => {
    const seasonId = await season(true)
    const person = await applicant('Sophie Turner')
    const companyId = newId('cpy')
    await rows('INSERT INTO companies_companies (id, name, created_at, updated_at) VALUES (?, \'Freshblood New Writing\', 0, 0)', companyId)
    await rows('INSERT INTO companies_contacts (id, company_id, account_id, receives, created_at, updated_at) VALUES (?, ?, ?, \'[]\', 0, 0)', newId('cpc'), companyId, person)
    const entryId = await accepted({ seasonId, productionId: await production(seasonId, 'Freshblood Shorts 2027'), applicantAccountId: person })
    expect(await rows('SELECT company_id, kind FROM companies_engagements WHERE source_ref = ?', `programme-planning:entry:${entryId}`)).toEqual([{ company_id: companyId, kind: 'act' }])
    expect(await rows('SELECT count(*) AS n FROM companies_companies WHERE name = \'Sophie Turner\'')).toEqual([{ n: 0 }])
    expect(await rows('SELECT count(*) AS n FROM companies_contacts WHERE company_id = ?', companyId)).toEqual([{ n: 1 }])
  })

  it('makes one confirmed engagement however often it is delivered, with a company made from the applicant and them as primary', async () => {
    const seasonId = await season()
    const productionId = await production(seasonId, 'Puppet Cabaret')
    const person = await applicant('Strings Attached Puppetry')
    const entryId = await accepted({ seasonId, productionId, applicantAccountId: person })
    await accepted({ seasonId, productionId, applicantAccountId: person }, entryId)

    const made = await rows<{ id: string, kind: string, state: string, title: string, company_id: string }>('SELECT id, kind, state, title, company_id FROM companies_engagements WHERE source_ref = ?', `programme-planning:entry:${entryId}`)
    expect(made.map(e => [e.kind, e.state, e.title])).toEqual([['visiting', 'confirmed', 'Puppet Cabaret']])
    expect(await rows('SELECT name FROM companies_companies WHERE id = ?', made[0]!.company_id)).toEqual([{ name: 'Strings Attached Puppetry' }])
    expect(await rows('SELECT account_id, is_primary FROM companies_contacts WHERE company_id = ?', made[0]!.company_id)).toEqual([{ account_id: person, is_primary: 1 }])
    expect(await rows('SELECT company_name FROM core_productions WHERE id = ?', productionId)).toEqual([{ company_name: 'Strings Attached Puppetry' }])
    expect(await rows('SELECT to_state FROM companies_engagement_events WHERE engagement_id = ?', made[0]!.id)).toEqual([{ to_state: 'confirmed' }])
  })

  it.skipIf(keptOff('festival'))('uses an existing company of the same name, makes an act in a festival season, and makes nothing for the theatre\'s own entry', async () => {
    await setModule('festival', true)
    const seasonId = await season(true)
    const first = await production(seasonId, 'Late Jazz')
    const person = await applicant('Blue Room Trio')
    await accepted({ seasonId, productionId: await production(seasonId, 'Early Jazz'), applicantAccountId: person })
    const entryId = await accepted({ seasonId, productionId: first, applicantAccountId: person })
    expect(await rows('SELECT count(*) AS n FROM companies_companies WHERE lower(name) = \'blue room trio\'')).toEqual([{ n: 1 }])
    expect(await rows('SELECT kind FROM companies_engagements WHERE source_ref = ?', `programme-planning:entry:${entryId}`)).toEqual([{ kind: 'act' }])

    const own = await accepted({ seasonId, productionId: await production(seasonId, 'Our Own Show'), applicantAccountId: null })
    expect(await rows('SELECT id FROM companies_engagements WHERE source_ref = ?', `programme-planning:entry:${own}`)).toEqual([])
    await setModule('festival', false)
  })
})
