// Authority from office (part 3, "Authority"; GV-04): worked out from terms and today's date on each
// request, stored nowhere. A post-holder holds a term of the post in office today; a member-of holds
// one of any post of the body. Ending a term early takes effect on the next request.
import { all, first, today } from '#kit'
import { accountScopeSql } from '#kit/accounts'
import { canonicalAccount } from '#modules/core'
import { LAST_DAY } from './terms'

export const IN_OFFICE = `FROM governance_terms t LEFT JOIN governance_term_ends e ON e.term_id = t.id JOIN governance_posts p ON p.id = t.post_id
  WHERE t.starts_on <= ?1 AND coalesce(${LAST_DAY}, '9999-12-31') >= ?1`

/** The posts an account (and any merged with it) holds on a day: SQL taking the account and the day as parameters. */
export const postsHeldSql = (account: string, day: string) =>
  `SELECT t.post_id ${IN_OFFICE.replaceAll('?1', day)} AND t.account_id IN (${accountScopeSql(account)})`

export type Office = { post: string } | { body: string } | Record<string, never>

function narrow(office: Office, at: number): { sql: string, params: string[] } {
  if ('post' in office) return { sql: ` AND t.post_id = ?${at}`, params: [office.post] }
  if ('body' in office) return { sql: ` AND p.body_id = ?${at}`, params: [office.body] }
  return { sql: '', params: [] }
}

export async function holdsOffice(accountId: string, office: Office, day?: string): Promise<boolean> {
  const { sql, params } = narrow(office, 3) // not-policy: the next numbered parameter
  return !!await first(`SELECT 1 ${IN_OFFICE} AND t.account_id IN (${accountScopeSql('?2')})${sql} LIMIT 1`, day ?? await today(), accountId, ...params)
}

/** The names of the posts a person holds today, for the capacity a sign-off is given in. */
export async function postsHeld(accountId: string): Promise<string[]> {
  const rows = await all<{ name: string }>(`SELECT DISTINCT p.name ${IN_OFFICE} AND t.account_id IN (${accountScopeSql('?2')}) ORDER BY p.name`, await today(), accountId)
  return rows.map(r => r.name)
}

/** Everyone in office now, in a post, a body or any: the survivors' ids. */
export async function officeHolders(office: Office): Promise<string[]> {
  const { sql, params } = narrow(office, 2) // not-policy: the next numbered parameter
  const rows = await all<{ id: string }>(`SELECT DISTINCT t.account_id AS id ${IN_OFFICE}${sql}`, await today(), ...params)
  return [...new Set(await Promise.all(rows.map(r => canonicalAccount(r.id))))].sort()
}

/** The body a record belongs to, for member-of: a body itself, or a post, a term or a meeting of it. */
export async function bodyOf(record?: { type: string, id: string }): Promise<string | null | undefined> {
  if (!record) return undefined
  if (record.type === 'governance.body') return record.id
  if (record.type === 'governance.post') return (await first<{ id: string }>('SELECT body_id AS id FROM governance_posts WHERE id = ?', record.id))?.id ?? null
  if (record.type === 'governance.term') return (await first<{ id: string }>('SELECT p.body_id AS id FROM governance_terms t JOIN governance_posts p ON p.id = t.post_id WHERE t.id = ?', record.id))?.id ?? null
  if (record.type === 'governance.meeting') return (await first<{ id: string }>('SELECT body_id AS id FROM governance_meetings WHERE id = ?', record.id))?.id ?? null
  return null
}

/** The post a record belongs to, for post-holder: a post itself, or a term of it. */
export async function postOf(record?: { type: string, id: string }): Promise<string | null | undefined> {
  if (!record) return undefined
  if (record.type === 'governance.post') return record.id
  if (record.type === 'governance.term') return (await first<{ id: string }>('SELECT post_id AS id FROM governance_terms WHERE id = ?', record.id))?.id ?? null
  return null
}
