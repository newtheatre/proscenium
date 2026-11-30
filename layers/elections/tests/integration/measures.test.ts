// EL-33: turnout for Reports through core.measure: papers cast, those entitled (now while voting, at
// close after) and their ratio, by election, month or committee year; any row under the minimum group is unsupported.
import { describe, expect, it } from 'vitest'
import { changeSetting, createUnit } from '#kit'
import { readMeasure } from '../../../core/server/measures/service'
import { inContext, rows } from '../../../../tests/integration/helpers'
import { at, DAY, member, req, run, useStage, voting } from './stage'

useStage()

const DECEMBER = { from: '2026-12-01', to: '2026-12-31' }
async function read(id: string, by: string[] = [], period = DECEMBER) {
  const answer = await inContext(() => readMeasure(id, { ...period, by } as never))
  return answer.state === 'ok' ? answer.rows : answer.state
}
const setting = (key: string, value: unknown) => inContext(async () => {
  const unit = createUnit()
  await changeSetting(unit.view(), key, value, { reason: 'test', confirm: true })
  await unit.commit()
})
async function election(voters: number): Promise<string> {
  const e = await voting([{ body: { kind: 'motion', title: 'Constitution', motionText: 'That it be amended.' } }])
  for (let i = 0; i < voters; i++) await req('POST', `/api/elections/${e.id}/vote`, { ballots: [] }, await member(`Voter ${i}`))
  return e.id
}

describe('turnout figures (EL-33)', () => {
  it('counts papers cast and those entitled by election and month, and refuses a small group', async () => {
    const big = await election(6)
    const entitledNow = await read('elections.eligible-voters', ['elections.election']) as { keys: Record<string, string>, value: number }[]
    expect(entitledNow).toEqual([{ keys: { 'elections.election': big }, value: expect.any(Number) }])
    at(18 * DAY + 60_000)
    await run()
    const eligible = (await rows<{ n: number }>('SELECT eligible_at_close AS n FROM elections_elections WHERE id = ?', big))[0]!.n
    expect(await read('elections.ballots-cast', ['elections.election'])).toEqual([{ keys: { 'elections.election': big }, value: 6 }])
    expect(await read('elections.ballots-cast', ['month'])).toEqual([{ keys: { month: '2026-12' }, value: 6 }])
    expect(await read('elections.ballots-cast', ['committee-year'])).toBe('unsupported')
    await setting('core.organisation.year-end', '07-31')
    expect(await read('elections.ballots-cast', ['committee-year'])).toEqual([{ keys: { 'committee-year': '2026-08-01' }, value: 6 }])
    expect(await read('elections.turnout', ['committee-year'])).toEqual([{ keys: { 'committee-year': '2026-08-01' }, value: expect.any(Number) }])
    expect(await read('elections.eligible-voters', ['elections.election'])).toEqual([{ keys: { 'elections.election': big }, value: eligible }])
    expect(await read('elections.turnout', ['elections.election'])).toEqual([{ keys: { 'elections.election': big }, value: expect.any(Number) }])
    expect(await read('elections.ballots-cast', [], { from: '2026-11-01', to: '2026-11-30' })).toEqual([])

    await election(2)
    expect(await read('elections.ballots-cast', ['elections.election'])).toBe('unsupported')
    expect(await read('elections.turnout', ['elections.election'])).toBe('unsupported')
  })
})
