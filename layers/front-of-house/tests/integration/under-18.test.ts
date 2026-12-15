// Under 18s on the rota (FH-56 to FH-58; ruling R3-25): the performance rota marks a person under 18
// for whoever runs it, and warns of a late finish and of a duty that sells alcohol.
import { beforeAll, describe, expect, it } from 'vitest'
import { env, person, setModule } from '../../../../tests/integration/helpers'
import { duty, manager, performance, ready, req, setting, shift } from './stage'

beforeAll(ready)

/** A volunteer with an account, and a day they turn 18 if one is given. */
async function volunteerAged(name: string, turns18On?: string) {
  const who = person(['front-of-house.shift.sign-up'])
  await env.DB.prepare("INSERT INTO core_accounts (id, name, origin, created_at, first_signed_in_at) VALUES (?, ?, 'invite', ?, ?)").bind(who.accountId, name, Date.now(), Date.now()).run()
  if (turns18On) await env.DB.prepare("INSERT INTO core_age_markers (account_id, turns_18_on, source, recorded_by, recorded_at) VALUES (?, ?, 'self', ?, ?)").bind(who.accountId, turns18On, who.accountId, Date.now()).run()
  return who
}

describe('under 18s on the performance rota (FH-56 to FH-58)', () => {
  it('marks them for whoever runs the rota, warns of a late finish once it is set, and shows a volunteer neither', async () => {
    await setModule('front-of-house', true)
    const p = await performance()
    const id = await shift(p.id, await duty('Usher'), 3)
    const young = await volunteerAged('Kit Young', '2040-01-01')
    const adult = await volunteerAged('Ada Adult')
    for (const who of [young, adult]) expect((await req('POST', `/api/front-of-house/shifts/${id}/sign-up`, {}, who)).status).toBe(200)

    const rota = async (viewer = manager) => (await req('GET', `/api/front-of-house/performances/${p.id}/rota`, undefined, viewer)).body.shifts[0].people
    const byName = (people: { accountId: string }[], who: { accountId?: string }) => people.find(x => x.accountId === who.accountId) as Record<string, unknown>
    let people = await rota()
    expect(byName(people, young)).toMatchObject({ underEighteen: true })
    expect(byName(people, young).lateFinish).toBeUndefined()
    expect(byName(people, adult).underEighteen).toBeUndefined()

    await setting('core.under-18.latest-finish', '19:00')
    people = await rota()
    expect(byName(people, young)).toMatchObject({ underEighteen: true, lateFinish: '19:00' })
    expect(byName(people, adult).lateFinish).toBeUndefined()

    const viewer = person(['front-of-house.shift.view'])
    const seen = await rota(viewer)
    expect(seen.length).toBe(2)
    expect(JSON.stringify(seen)).not.toContain('underEighteen')
    const own = await req('GET', `/api/front-of-house/shifts/${id}`, undefined, young)
    expect(JSON.stringify(own.body)).not.toMatch(/underEighteen|lateFinish/)
  })
  it('warns of an under 18 on a duty that sells alcohol, and not of an adult (FH-58)', async () => {
    const p = await performance()
    const bar = await duty('Bar', { sellsAlcohol: true })
    expect((await req('GET', '/api/front-of-house/duties')).body.duties.find((d: { id: string }) => d.id === bar)).toMatchObject({ sellsAlcohol: true })
    const id = await shift(p.id, bar, 3)
    const young = await volunteerAged('Lou Young', '2040-01-01')
    const adult = await volunteerAged('Bea Adult')
    for (const who of [young, adult]) expect((await req('POST', `/api/front-of-house/shifts/${id}/sign-up`, {}, who)).status).toBe(200)
    const people = (await req('GET', `/api/front-of-house/performances/${p.id}/rota`)).body.shifts[0].people as { accountId: string, alcohol?: boolean }[]
    expect(people.find(x => x.accountId === young.accountId)).toMatchObject({ underEighteen: true, alcohol: true })
    expect(people.find(x => x.accountId === adult.accountId)!.alcohol).toBeUndefined()
  })
})
