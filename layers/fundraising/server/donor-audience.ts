// Past donors as a Communications audience source (FR-35). The contract is Communications' spec 05,
// "communications.audience-source"; that module is not written yet, so its shape is copied here.
import { z } from 'zod'
import { all, first, today } from '#kit'

interface AudienceSubject { accountId: string }
interface AudienceAddress { email: string }
interface AudienceParameter { key: string, kind: 'record' | 'number', type?: string, min?: number }
export interface AudienceSource {
  key: string
  side: 'audience' | 'members'
  parameters: AudienceParameter[]
  notices: boolean
  ability: string
  count: (params: unknown) => Promise<number>
  page: (params: unknown, cursor: string | null) => Promise<{ subjects: (AudienceSubject | AudienceAddress)[], next: string | null }>
}

const donorParameters = z.object({
  fund: z.string().min(1).optional(),
  campaign: z.string().min(1).optional(),
  months: z.number().int().min(1).optional(),
}).strict()

const PAGE = 500 // not-policy: how many subjects one page carries
const SURVIVOR = 'coalesce((SELECT coalesce(a.merged_into_id, a.id) FROM core_accounts a WHERE a.id = d.account_id), d.account_id)'
// One key per donor: the survivor of an account, else the address; a gift with neither is erased.
const DONORS = `SELECT DISTINCT CASE WHEN d.account_id IS NOT NULL THEN 'a:' || ${SURVIVOR} ELSE 'e:' || lower(d.contact_email) END AS k
  FROM fundraising_donations d
  WHERE d.state IN ('received', 'refunded') AND (d.account_id IS NOT NULL OR d.contact_email IS NOT NULL)
    AND (?1 IS NULL OR d.fund_id = ?1) AND (?2 IS NULL OR d.campaign_id = ?2)
    AND (?3 IS NULL OR d.received_on >= date(?4, '-' || ?3 || ' months'))`

async function filters(params: unknown): Promise<unknown[]> {
  const p = donorParameters.parse(params)
  return [p.fund ?? null, p.campaign ?? null, p.months ?? null, await today()]
}

export async function donorCount(params: unknown): Promise<number> {
  const row = await first<{ n: number }>(`SELECT count(*) AS n FROM (${DONORS})`, ...await filters(params))
  return row?.n ?? 0
}

export async function donorPage(params: unknown, cursor: string | null, limit = PAGE): Promise<{ subjects: (AudienceSubject | AudienceAddress)[], next: string | null }> {
  const keys = await all<{ k: string }>(`SELECT k FROM (${DONORS}) WHERE ?5 IS NULL OR k > ?5 ORDER BY k LIMIT ?6`, ...await filters(params), cursor, limit)
  const subjects = keys.map(({ k }) => k.startsWith('a:') ? { accountId: k.slice(2) } : { email: k.slice(2) })
  return { subjects, next: keys.length === limit ? keys.at(-1)!.k : null }
}
