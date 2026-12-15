// EL-23 (rule E7): the returning officer extends voting with a reason, only while it is open, never
// shorter and never past the meeting; the log records it and a notice goes to those entitled.
import { describe, expect, it } from 'vitest'
import { rows } from '../../../../tests/integration/helpers'
import { at, cast, DAY, member, NOW, req, run, useStage, voting } from './stage'

useStage()

const HOUR = 3_600_000
const CLOSES = NOW + 18 * DAY
const motion = { body: { kind: 'motion', title: 'Constitution', motionText: 'That the constitution be amended.' } }
const extend = (id: string, body: object, actor = cast.officer) => req('POST', `/api/elections/${id}/extend`, body, actor)
const closesAt = async (id: string) => (await rows<{ at: number }>('SELECT voting_closes_at AS at FROM elections_elections WHERE id = ?', id))[0]!.at
const told = async (id: string) => (await rows<{ n: number }>('SELECT count(*) AS n FROM core_notifications WHERE type_key = \'elections.voting-extended\' AND subject_id = ?', id))[0]!.n

describe('extending voting (EL-23)', () => {
  it('moves the close later, logs the old and new times and tells everyone entitled', async () => {
    const voter = await member('Entitled')
    const { id } = await voting([motion])
    const done = await extend(id, { votingClosesAt: CLOSES + 6 * HOUR, reason: 'The voting page was down for an afternoon.' })
    expect(done.status).toBe(200)
    expect(await closesAt(id)).toBe(CLOSES + 6 * HOUR)
    const log = (await req('GET', `/api/elections/${id}/log`, undefined, cast.officer)).body.log as { action: string, figures: Record<string, number>, actorRole: string }[]
    expect(log[0]).toMatchObject({ action: 'voting-extended', actorRole: 'returning-officer', figures: { from: CLOSES, to: CLOSES + 6 * HOUR } })
    expect(await rows('SELECT count(*) AS n FROM core_notifications WHERE type_key = \'elections.voting-extended\' AND account_id = ?', voter.accountId)).toEqual([{ n: 1 }])
    at(18 * DAY + HOUR)
    await run()
    expect((await rows<{ state: string }>('SELECT state FROM elections_elections WHERE id = ?', id))[0]!.state).toBe('voting')
  })

  it('never shortens voting or leaves it where it is', async () => {
    const { id } = await voting([motion])
    expect((await extend(id, { votingClosesAt: CLOSES - HOUR, reason: 'Shorter' })).body.code).toBe('elections.voting.not-later')
    expect((await extend(id, { votingClosesAt: CLOSES, reason: 'The same' })).body.code).toBe('elections.voting.not-later')
    expect(await closesAt(id)).toBe(CLOSES)
    expect(await told(id)).toBe(0)
  })

  it('refuses an extension past the meeting', async () => {
    const { id } = await voting([motion], { meetingAt: NOW + 17 * DAY })
    const refused = await extend(id, { votingClosesAt: CLOSES + HOUR, reason: 'More time' })
    expect(refused.status).toBe(409)
    expect(refused.body.code).toBe('elections.voting.past-meeting')
    expect(await closesAt(id)).toBe(CLOSES)
  })

  it('refuses once voting has closed, even before the clock has moved it', async () => {
    const { id } = await voting([motion])
    at(18 * DAY + 1000)
    expect((await extend(id, { votingClosesAt: CLOSES + DAY, reason: 'Late' })).body.code).toBe('elections.voting.not-open')
    await run()
    expect((await extend(id, { votingClosesAt: CLOSES + DAY, reason: 'Late' })).body.code).toBe('elections.voting.not-open')
  })

  it('is for the returning officer, with a reason', async () => {
    const { id } = await voting([motion])
    expect((await extend(id, { votingClosesAt: CLOSES + HOUR, reason: 'More time' }, cast.manager)).status).toBe(403)
    expect((await extend(id, { votingClosesAt: CLOSES + HOUR, reason: ' ' })).status).toBe(422)
    expect(await closesAt(id)).toBe(CLOSES)
  })
})
