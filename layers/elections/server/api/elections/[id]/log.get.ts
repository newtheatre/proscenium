// EL-30's read, for officials: the election log, newest first, numbers and ids only.
import { getRouterParam } from 'nuxt/server'
import { all, defineRoute } from '#kit'
import type { LogRow } from '../../../log'

export default defineRoute({
  ability: 'elections.election.view',
  record: event => ['elections.election', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record }) => {
  const rows = await all<Omit<LogRow, 'figures'> & { figures: string }>('SELECT id, action, figures, actor_role AS actorRole, created_at AS at FROM elections_log WHERE election_id = ? ORDER BY created_at DESC, id DESC', record!.id)
  return { log: rows.map(r => ({ ...r, figures: JSON.parse(r.figures) as LogRow['figures'] })) }
})
