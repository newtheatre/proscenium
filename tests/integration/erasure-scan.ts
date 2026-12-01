// The erasure scan (foundations test plan, "Conformance checks"): after a file has erased somebody,
// no column of any table still holds their name or one of their addresses. A column kept on purpose
// (`retain`) or published (`col.public`) is passed over, as are a name or an address a live account still uses.
import { useRegistry } from '#kit/registry'
import type { TableMeta } from '#kit/db'
import { erasedPeople } from '../fixtures/modules/notify/server/contributions/core.erasure-handler/watch'
import { env } from './helpers'

const NOT_TEXT = new Set(['id', 'ref', 'account', 'timestamp', 'localDate', 'minor', 'currency'])
// Found by the scan and waiting on a decision (docs/kit/README.md, "The erasure scan"): reported, not failed.
// The person's own rows go; these are someone else's message that names them.
const AWAITING: Record<string, string> = {
  'core_inbox_items.title': 'another person\'s inbox message that names the person erased, such as a claim to approve',
  'core_inbox_items.body': 'another person\'s inbox message that names the person erased, such as a claim to approve',
  'core_notifications.payload': 'another person\'s notification not yet delivered; the sweep clears it once it is',
}
// A name this short is too common to tell one person from another.
const SHORTEST_NAME = 6 // not-policy: a test heuristic

async function stillUsed(name: string | null, emails: string[]): Promise<string[]> {
  const out: string[] = []
  if (name && name.length >= SHORTEST_NAME && !await env.DB.prepare('SELECT 1 FROM core_accounts WHERE name = ? AND anonymised_at IS NULL').bind(name).first()) out.push(name)
  for (const email of emails) {
    if (!await env.DB.prepare('SELECT 1 FROM core_account_emails e JOIN core_accounts a ON a.id = e.account_id WHERE lower(e.address) = lower(?) AND a.anonymised_at IS NULL').bind(email).first()) out.push(email)
  }
  return out
}

/** Each place a person erased in this file can still be found, as `table.column`: one query a table, sent in one batch. */
export async function erasureScan(): Promise<string[]> {
  const needles: string[] = []
  for (const person of erasedPeople.splice(0)) needles.push(...await stillUsed(person.name, person.emails))
  if (!needles.length) return []
  const lowered = JSON.stringify([...new Set(needles.map(n => n.toLowerCase()))])
  const tables = [...(useRegistry().tables as Map<string, { meta: TableMeta }>).values()]
    .map(({ meta }) => ({ name: meta.name, columns: Object.values(meta.columns).filter(c => !NOT_TEXT.has(c.meta.helper) && c.meta.class !== 'public' && c.meta.erase !== 'retain').map(c => c.sql) }))
    .filter(t => t.columns.length)
  const results = await env.DB.batch(tables.map(t => env.DB.prepare(`SELECT ${t.columns.map((c, i) => `max(instr(lower(CAST(x."${c}" AS TEXT)), n.value) > 0) AS c${i}`).join(', ')}
    FROM "${t.name}" x JOIN json_each(?) n`).bind(lowered)))
  const found = tables.flatMap((t, i) => {
    const hit = (results[i]!.results[0] ?? {}) as Record<string, number | null>
    return t.columns.filter((_, j) => hit[`c${j}`]).map(c => `${t.name}.${c}`)
  })
  for (const place of found.filter(p => AWAITING[p])) console.warn(`Erasure scan, awaiting a decision: ${place} (${AWAITING[place]})`)
  return found.filter(p => !AWAITING[p]).map(p => `${p} still holds the name or an address of someone erased in this file`)
}
