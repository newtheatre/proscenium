// Past donors as a Communications audience source (FR-35). Communications is a soft dependency, so its
// contract (communications server/points/audience-source.ts) cannot be imported; keep this in step with it.
import { z } from 'zod'
import { all, first, today } from '#kit'
import { accountScopeSql } from '#kit/accounts'

type AudienceSubject = { accountId: string } | { email: string }
type AudienceParameter
  = | { kind: 'record', type: string, optional?: boolean, label?: string }
    | { kind: 'number', min: number, max: number, optional?: boolean, label?: string }
type AudienceParams = Record<string, string | number | undefined>
interface AudiencePage { subjects: AudienceSubject[], next: string | null }
export interface AudienceSource {
  label: string
  side: 'audience' | 'members'
  parameters: Record<string, AudienceParameter>
  notices: boolean
  ability: string
  count: (params: AudienceParams) => Promise<number>
  page: (params: AudienceParams, cursor: string | null) => Promise<AudiencePage>
  includes: (params: AudienceParams, accountId: string) => Promise<boolean>
}

const donorParameters = z.object({
  fund: z.string().min(1).optional(),
  campaign: z.string().min(1).optional(),
  months: z.number().int().min(1).max(120).optional(), // not-policy: as the source declares it
}).strict()

const PAGE = 500 // not-policy: how many subjects one page carries
const SURVIVOR = 'coalesce((SELECT coalesce(a.merged_into_id, a.id) FROM core_accounts a WHERE a.id = d.account_id), d.account_id)'
const GAVE = `d.state IN ('received', 'refunded') AND (?1 IS NULL OR d.fund_id = ?1) AND (?2 IS NULL OR d.campaign_id = ?2)
    AND (?3 IS NULL OR d.received_on >= date(?4, '-' || ?3 || ' months'))`
// One key per donor: the survivor of an account, else the address; a gift with neither is erased.
const DONORS = `SELECT DISTINCT CASE WHEN d.account_id IS NOT NULL THEN 'a:' || ${SURVIVOR} ELSE 'e:' || lower(d.contact_email) END AS k
  FROM fundraising_donations d WHERE ${GAVE} AND (d.account_id IS NOT NULL OR d.contact_email IS NOT NULL)`
// The same question for one account, its merged-away accounts' gifts counting as its own (COM-29).
const GAVE_AS = `SELECT 1 AS found FROM fundraising_donations d WHERE ${GAVE}
    AND d.account_id IN (${accountScopeSql('?5')}) LIMIT 1`

async function filters(params: unknown): Promise<unknown[]> {
  const p = donorParameters.parse(params)
  return [p.fund ?? null, p.campaign ?? null, p.months ?? null, await today()]
}

export async function donorCount(params: unknown): Promise<number> {
  const row = await first<{ n: number }>(`SELECT count(*) AS n FROM (${DONORS})`, ...await filters(params))
  return row?.n ?? 0
}

export async function donorPage(params: unknown, cursor: string | null, limit = PAGE): Promise<AudiencePage> {
  const keys = await all<{ k: string }>(`SELECT k FROM (${DONORS}) WHERE ?5 IS NULL OR k > ?5 ORDER BY k LIMIT ?6`, ...await filters(params), cursor, limit)
  const subjects = keys.map(({ k }) => k.startsWith('a:') ? { accountId: k.slice(2) } : { email: k.slice(2) })
  return { subjects, next: keys.length === limit ? keys.at(-1)!.k : null }
}

export async function donorIncludes(params: unknown, accountId: string): Promise<boolean> {
  return Boolean(await first(GAVE_AS, ...await filters(params), accountId))
}
