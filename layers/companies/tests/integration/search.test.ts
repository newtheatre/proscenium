// Searching companies by name (core.search-source, spec 05): what the palette and a company picker use.
import { beforeAll, describe, expect, it } from 'vitest'
import { newId, nowMs } from '#kit'
import { call, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import searchGet from '../../server/api/companies/search.get'

const app = server({ 'GET /api/companies/search': searchGet })
const viewer = person(['companies.company.view'])
const search = async (q: string, actor = viewer) => {
  const response = await call(app, 'GET', `/api/companies/search?q=${encodeURIComponent(q)}`, { actor: { ...actor, reassertedAt: nowMs() } })
  return { status: response.status, body: await response.json() }
}
const live = newId('cpy')
const archived = newId('cpy')
const merged = newId('cpy')

beforeAll(async () => {
  await setModule('companies', true)
  await rows('INSERT INTO companies_companies (id, name, legal_name, created_at, updated_at) VALUES (?, \'Quill Search Players\', \'Quill Search Ltd\', 0, 0)', live)
  await rows('INSERT INTO companies_companies (id, name, archived_at, created_at, updated_at) VALUES (?, \'Old Quill Search\', 1, 0, 0)', archived)
  await rows('INSERT INTO companies_companies (id, name, merged_into_id, archived_at, created_at, updated_at) VALUES (?, \'Quill Search Twin\', ?, 1, 0, 0)', merged, live)
})

describe('searching companies', () => {
  it('finds them by name or legal name from two letters, wildcards taken literally, archived last and merged ones never, for someone who may see them', async () => {
    expect((await search('quill search')).body).toEqual({ ids: [live, archived] })
    expect((await search('search ltd')).body).toEqual({ ids: [live] })
    expect((await search('')).body).toEqual({ ids: [] })
    expect((await search('q')).body).toEqual({ ids: [] })
    expect((await search('%%')).body).toEqual({ ids: [] })
    expect((await search('__')).body).toEqual({ ids: [] })
    expect((await search('quill', person([]))).status).toBe(403)
  })
})
