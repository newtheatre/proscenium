// COM-01, COM-02: one list, its wordings newest first, and whether its side and basis still move.
import { getRouterParam } from 'h3'
import { defineRoute } from '#kit'
import { hasAnyone, listById, wordingsOf } from '../../../lists'

export default defineRoute({
  ability: 'communications.list.read',
  record: event => ['communications.list', getRouterParam(event, 'id')],
  rateLimit: 'default',
}, async (_event, { record }) => {
  const row = await listById(record!.id)
  const wordings = await wordingsOf(row.id)
  return {
    list: { id: row.id, key: row.key, name: row.name, description: row.description, side: row.side, joinMode: row.join_mode, basis: row.basis, sourceKey: row.source_key, doubleOptIn: row.double_opt_in === null ? null : row.double_opt_in === 1, offerAtSignup: row.offer_at_signup === 1, state: row.state },
    locked: await hasAnyone(row.id),
    wordings: wordings.map(w => ({ id: w.id, locale: w.locale, version: w.version, text: w.text, createdAt: w.created_at })),
  }
})
