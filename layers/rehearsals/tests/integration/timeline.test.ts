// RH-39: published and done calls sit on the production's schedule for whoever reads its rehearsals;
// drafts do not, and a reader without rehearsals.schedule.read sees only the other sources.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { setClock } from '#kit'
import { call, person, server } from '../../../../tests/integration/helpers'
import readSchedule from '../../../productions/server/api/productions/[id]/schedule.get'
import { NOV_24, at, kind, manager, ok, production, ready, req } from './stage'

const more = server({ 'GET /api/productions/:id/schedule': readSchedule })
const sm = manager()
const schedule = async (productionId: string, abilities: string[]) =>
  (await (await call(more, 'GET', `/api/productions/${productionId}/schedule?from=2026-12-01&to=2026-12-31`, { actor: person(abilities) })).json() as { entries: { title: string, kind: string, source: string }[] }).entries

beforeAll(ready)
afterAll(() => setClock(undefined))

describe('calls on the production timeline (RH-39)', () => {
  it('lists published calls by kind and title, leaves drafts out, and only for readers of the rehearsals', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const make = async (title: string | null, day: number) => ok(await req(sm, 'POST', '/api/rehearsals/calls', {
      productionId, kindTermId: await kind(), title, startsAt: at(day, 19), endsAt: at(day, 22), bookableId: null, place: 'The studio', notes: null, privateNotes: null, people: [],
    })).callId as string
    const published = await make('Act 1', 1)
    await make('Act 2', 2)
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${published}/publish`, {}))
    const seen = await schedule(productionId, ['productions.task.view', 'rehearsals.schedule.read'])
    expect(seen.filter(e => e.source === 'rehearsals.rehearsals.calls')).toEqual([expect.objectContaining({ title: expect.stringContaining('Act 1'), kind: 'rehearsal' })])
    expect((await schedule(productionId, ['productions.task.view'])).filter(e => e.kind === 'rehearsal')).toEqual([])
  })
})
