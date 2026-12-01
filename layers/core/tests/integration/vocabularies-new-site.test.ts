// A new site with every module switched on makes all their vocabularies on its first venue. Each is a
// unit of its own, so however many modules declare one, none passes the statement limit.
import { describe, expect, it } from 'vitest'
import { useRegistry } from '#kit/registry'
import createVenue from '../../server/api/core/venues/index.post'
import { declaredVocabularies } from '../../server/vocabularies/service'
import { call, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'

const handle = server({ 'POST /api/core/venues': createVenue })

describe('a new site\'s vocabularies', () => {
  it('makes every module\'s vocabularies on the first venue, however many there are', async () => {
    for (const id of useRegistry().modules.keys()) await setModule(id, true)
    const made = await call(handle, 'POST', '/api/core/venues', { actor: person(['core.venue.manage']), body: { name: 'The Studio' } })
    expect(made.status, await made.clone().text()).toBe(200)
    const declared = await inContext(declaredVocabularies)
    const have = new Set((await rows<{ key: string }>('SELECT key FROM core_vocabularies')).map(r => r.key))
    expect(declared.size).toBeGreaterThan(25)
    expect([...declared.keys()].filter(k => !have.has(k))).toEqual([])
  })
})
