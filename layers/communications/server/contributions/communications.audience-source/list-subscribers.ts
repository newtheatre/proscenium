// A list's subscribers (part 4): accounts and addresses with a subscribed row, on the list's side.
// Paged by row id, so a snapshot taken page by page is stable; a set-aside row is nobody's.
import { sql } from 'drizzle-orm'
import { inAccountScope, useDb } from '#kit'
import type { AudienceSource, AudienceSubject } from '../../points/audience-source'
import { listById } from '../../lists'

const PAGE = 500 // not-policy: subjects a page, as the other sources page
const subscribed = (list: unknown) => sql`list_id = ${String(list)} AND state = 'subscribed' AND set_aside_merge_id IS NULL`

export default {
  label: 'communications.sources.list-subscribers',
  side: 'audience',
  sideOf: async params => (await listById(String(params.list))).side,
  parameters: { list: { kind: 'record', type: 'communications.list' } },
  notices: false,
  ability: 'communications.subscriber.read',
  abilityOn: 'list',
  async count(params) {
    const rows = await useDb().all<{ n: number }>(sql`SELECT count(*) AS n FROM communications_subscriptions WHERE ${subscribed(params.list)}`)
    return rows[0]?.n ?? 0
  },
  async page(params, cursor) {
    const rows = await useDb().all<{ id: string, account_id: string | null, email: string | null }>(sql`SELECT id, account_id, email FROM communications_subscriptions
      WHERE ${subscribed(params.list)} AND id > ${cursor ?? ''} ORDER BY id LIMIT ${PAGE + 1}`)
    const taken = rows.slice(0, PAGE)
    const subjects: AudienceSubject[] = taken.map(r => r.account_id ? { accountId: r.account_id } : { email: r.email! })
    return { subjects, next: rows.length > PAGE ? taken.at(-1)!.id : null }
  },
  async includes(params, accountId) {
    return (await useDb().all(sql`SELECT 1 FROM communications_subscriptions WHERE ${subscribed(params.list)} AND ${inAccountScope('account_id', accountId)} LIMIT 1`)).length > 0
  },
} satisfies AudienceSource
