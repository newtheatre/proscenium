// The audience sources (part 4): finding one, checking its parameters and paging a list of account
// ids. A source that resolves to ids in memory pages them in id order, so a snapshot is stable.
import { refuse, usePoint } from '#kit'
import { useRegistry } from '#kit/registry'
import type { AudienceParams, AudiencePage, AudienceSide, AudienceSource } from './points/audience-source'

const PAGE = 500 // not-policy: subjects a page, under core.units.set-rows-limit's floor
// A source with no includes() of its own is walked at most this far for one account: 20,000 people.
const WALK_PAGES = 40 // not-policy: a bound on one read, not a rule

export interface AvailableSource extends AudienceSource { key: string, module: string }

/** Every source whose module is on, optionally of one side; one whose side is its record's is on both. */
export async function audienceSources(side?: AudienceSide): Promise<AvailableSource[]> {
  const found = await usePoint<AudienceSource>('communications.audience-source')
  return found.filter(c => !side || c.value.side === side || c.value.sideOf).map(c => ({ ...c.value, key: c.id, module: c.module }))
}

/** The side a source chooses with these parameters. */
export async function sideOfSource(source: AudienceSource, params: AudienceParams): Promise<AudienceSide> {
  return source.sideOf ? await source.sideOf(params) : source.side
}

/** One source, or a refusal naming it as unavailable (its module is off, or there is none). */
export async function audienceSource(key: string): Promise<AvailableSource> {
  const found = (await audienceSources()).find(s => s.key === key)
  if (!found) refuse('communications.source.unavailable', 'That way of choosing people is not available.', { status: 409 })
  return found
}

/** The parameters as the source declares them: each required one present, numbers in range, nothing else. */
export function checkParams(source: AudienceSource, params: AudienceParams): AudienceParams {
  const out: AudienceParams = {}
  for (const [name, p] of Object.entries(source.parameters)) {
    const value = params[name]
    if (value === undefined || value === '') {
      if (!p.optional) refuse('communications.source.parameter', `"${name}" is needed.`, { status: 422 })
      continue
    }
    const ok = p.kind === 'number'
      ? typeof value === 'number' && Number.isInteger(value) && value >= p.min && value <= p.max
      : typeof value === 'string' && (p.kind !== 'ability' || useRegistry().abilities.has(value))
    if (!ok) refuse('communications.source.parameter', `"${name}" is not right.`, { status: 422 })
    out[name] = value
  }
  if (Object.keys(params).some(k => !(k in source.parameters))) refuse('communications.source.parameter', 'There is a parameter this source does not take.', { status: 422 })
  return out
}

/** A page of account ids taken in id order after `cursor`. */
export function pageOfAccounts(ids: Iterable<string>, cursor: string | null): AudiencePage {
  const sorted = [...new Set(ids)].sort().filter(id => cursor === null || id > cursor)
  const taken = sorted.slice(0, PAGE)
  return { subjects: taken.map(accountId => ({ accountId })), next: sorted.length > PAGE ? taken.at(-1)! : null }
}

/** A source over a list of account ids worked out in memory: count, page and includes read the same list. */
export function accountsSource(base: Omit<AudienceSource, 'count' | 'page' | 'includes'>, ids: (params: AudienceParams) => Promise<string[]>): AudienceSource {
  return {
    ...base,
    count: async params => new Set(await ids(params)).size,
    page: async (params, cursor) => pageOfAccounts(await ids(params), cursor),
    includes: async (params, accountId) => (await ids(params)).includes(accountId),
  }
}

/** Whether a source chooses this account: its own answer, or failing that a walk through its pages. */
export async function sourceIncludes(source: AudienceSource, params: AudienceParams, accountId: string): Promise<boolean> {
  if (source.includes) return source.includes(params, accountId)
  let cursor: string | null = null
  for (let n = 0; n < WALK_PAGES; n++) {
    const page: AudiencePage = await source.page(params, cursor)
    if (page.subjects.some(s => 'accountId' in s && s.accountId === accountId)) return true
    if (!page.next) return false
    cursor = page.next
  }
  return false
}
