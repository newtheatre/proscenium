// People for the audit log's person filter: found by name or address (?q=) or turned from ids into
// names (?ids=). Erased and merged accounts are named as everywhere else.
import { getQuery } from 'nuxt/server'
import { defineRoute } from '#kit'
import { accountLabel, searchAccounts } from '#modules/core'

const MOST_IDS = 20 // not-policy: one filter's worth of chosen people

export default defineRoute({ ability: 'core.audit.view', rateLimit: 'default' }, async (event) => {
  const query = getQuery(event) as Record<string, string | undefined>
  const ids = (query.ids ?? '').split(',').filter(Boolean).slice(0, MOST_IDS)
  if (ids.length) return { rows: await Promise.all(ids.map(async id => ({ value: id, label: await accountLabel(id) }))) }
  return { rows: (await searchAccounts((query.q ?? '').trim())).map(p => ({ value: p.id, label: p.label })) }
})
