// COM-01, COM-02: one list with its counts, its wordings newest first, and whether its side and basis still move.
import { getRouterParam } from 'nuxt/server'
import { can, defineRoute } from '#kit'
import { catalogueValues } from '#kit/catalogues'
import { hasAnyone, listWithCounts, wordingsOf } from '../../../lists'

export default defineRoute({
  ability: 'communications.list.read',
  record: event => ['communications.list', getRouterParam(event, 'id', { decode: true })],
  rateLimit: 'default',
}, async (_event, { record, actor }) => {
  const list = await listWithCounts(record!.id)
  const wordings = await wordingsOf(list.id)
  const on = ['communications.list', list.id] as const
  return {
    list,
    locked: await hasAnyone(list.id),
    canManage: (await can(actor, 'communications.list.manage', on)).allowed,
    canSeeSubscribers: (await can(actor, 'communications.subscriber.read', on)).allowed,
    canManageSubscribers: (await can(actor, 'communications.subscriber.manage', on)).allowed,
    canExport: (await can(actor, 'communications.subscriber.export', on)).allowed,
    wordings: wordings.map(w => ({ id: w.id, locale: w.locale, version: w.version, text: w.text, createdAt: w.created_at })),
    // The languages a wording may be in: the site's, and any a wording is in already.
    languages: [...new Set([...catalogueValues('language'), ...wordings.map(w => w.locale)])],
  }
})
