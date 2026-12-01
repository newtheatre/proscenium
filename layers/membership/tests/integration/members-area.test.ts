// The members' area for somebody who is not a member: a signed-in person whose membership has
// lapsed, or who never had one, is sent to My membership (which says when theirs ended and how to
// renew or join) rather than told the page does not exist. Signed out, they are asked to sign in.
import { beforeAll, describe, expect, it } from 'vitest'
import { newId } from '#kit'
import access from '../../../core/server/api/core/access.get'
import impact from '../../../core/server/api/core/modules/[id]/impact.get'
import { call, env, person, server } from '../../../../tests/integration/helpers'
import { NOV_17, applicant, ready, req, scheme } from './stage'

beforeAll(ready)

const guard = server({ 'GET /api/core/access': access, 'GET /api/core/modules/:id/impact': impact })
const decide = async (path: string, actor?: ReturnType<typeof person>) => (await (await call(guard, 'GET', `/api/core/access?path=${encodeURIComponent(path)}`, { actor })).json()) as { decision: string, to?: string }

describe("the members' area for somebody who is not a member", () => {
  it('sends a lapsed member and a non-member to My membership, and a member in', async () => {
    const id = await scheme({ side: 'members' })
    await req('POST', `/api/membership/schemes/${id}/state`, { to: 'open' })
    const lapsed = await req('POST', `/api/membership/schemes/${id}/members`, { address: 'lapsed-area@example.org', name: 'Priya Lapsed', startsOn: '2025-01-01', endsOn: '2025-12-31' })
    expect(lapsed.status, JSON.stringify(lapsed.body)).toBe(200)

    const priya = person([], { accountId: lapsed.body.accountId })
    expect(await decide('/members', priya)).toEqual({ decision: 'redirect', to: '/account/membership?from=members' })
    expect(await decide('/members', person([]))).toEqual({ decision: 'redirect', to: '/account/membership?from=members' })
    expect((await decide('/members')).decision).toBe('sign-in')

    const ada = await applicant('Ada Member')
    expect((await req('POST', `/api/membership/schemes/${id}/join`, {}, ada)).status).toBe(200)
    expect((await decide('/members', ada)).decision).toBe('allow')
  })
})

describe('switching Membership off (MEM-46)', () => {
  const losing = async (actor = person(['core.modules.manage'])) => {
    const response = await call(guard, 'GET', '/api/core/modules/membership/impact', { actor })
    return { status: response.status, body: await response.json() as { losesMembersArea: number | null, complete: boolean } }
  }

  it('counts the people it would leave with no standing, and leaves out anyone a role keeps in', async () => {
    const id = await scheme({ side: 'members' })
    await req('POST', `/api/membership/schemes/${id}/state`, { to: 'open' })
    const before = (await losing()).body
    expect(before).toMatchObject({ complete: true })

    const only = await applicant('Only A Member')
    const kept = await applicant('Also On A Role')
    for (const who of [only, kept]) expect((await req('POST', `/api/membership/schemes/${id}/join`, {}, who)).status).toBe(200)
    expect((await losing()).body.losesMembersArea).toBe(before.losesMembersArea! + 2)

    const roleId = newId('rol')
    await env.DB.prepare("INSERT INTO core_roles (id, key, name, fixed, opens_members_area, needs_managed_identity, expiry_rule, created_at) VALUES (?, ?, 'Crew', 0, 1, 0, 'none', ?)").bind(roleId, `role-${roleId.slice(-10)}`, NOV_17).run()
    await env.DB.prepare("INSERT INTO core_grants (id, account_id, role_id, scope, starts_at, granted_by, granted_at) VALUES (?, ?, ?, 'site', ?, 'acc_testgranter', ?)").bind(newId('gra'), kept.accountId, roleId, NOV_17 - 1000, NOV_17 - 1000).run()
    expect((await losing()).body.losesMembersArea).toBe(before.losesMembersArea! + 1)
    expect((await losing(person(['core.health.view']))).status).toBe(403)
  })
})
