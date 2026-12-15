// GV-17: office as a core.requirement source, one for bodies and one for posts. Met on each day of a
// term in office, in the theatre's dates; a body or post no longer kept answers unavailable.
import { all, defineRequirementSource, localDate, type RequirementSource, type SourceAnswer } from '#kit'
import { holdsOffice, type Office } from './office'

interface Kind {
  prefix: string
  table: 'governance_bodies' | 'governance_posts'
  label: (name: string) => string
  gone: string
  signIn: string
  office: (id: string) => Office
}

interface Named { id: string, name: string, archived: boolean }

async function named(kind: Kind): Promise<Map<string, Named>> {
  const rows = await all<{ id: string, name: string, archivedAt: number | null }>(`SELECT id, name, archived_at AS archivedAt FROM ${kind.table} ORDER BY name COLLATE NOCASE`)
  return new Map(rows.map(r => [r.id, { id: r.id, name: r.name, archived: r.archivedAt !== null }]))
}

async function answer(kind: Kind, { account, ref, found, day }: { account: string | null, ref: string, found?: Named, day: string }): Promise<SourceAnswer> {
  if (!found) return { account, ref, verdict: 'unavailable', summary: kind.gone }
  const forWhom = `This is for the ${found.name}.`
  if (!account) return { account, ref, verdict: 'not-met', reason: `${forWhom} ${kind.signIn}`, summary: 'Not signed in.' }
  return await holdsOffice(account, kind.office(found.id), day)
    ? { account, ref, verdict: 'met', summary: `${kind.label(found.name)}: in office.` }
    : { account, ref, verdict: 'not-met', reason: forWhom, summary: `${kind.label(found.name)}: not in office.` }
}

export function officeRequirement(kind: Kind): RequirementSource {
  const idOf = (ref: string) => ref.slice(kind.prefix.length)
  return defineRequirementSource({
    async options(query) {
      const q = query.trim().toLowerCase()
      return [...(await named(kind)).values()].filter(r => !r.archived)
        .map(r => ({ reference: `${kind.prefix}${r.id}`, label: kind.label(r.name) }))
        .filter(o => !q || o.label.toLowerCase().includes(q))
    },

    async describe(refs) {
      const all = await named(kind)
      return Object.fromEntries(refs.map((ref) => {
        const found = all.get(idOf(ref))
        return [ref, { label: found ? kind.label(found.name) : kind.gone }]
      }))
    },

    async check(accounts, refs, at) {
      const [all, day] = await Promise.all([named(kind), localDate(at)])
      const out: SourceAnswer[] = []
      for (const ref of refs) for (const account of accounts) out.push(await answer(kind, { account, ref, found: all.get(idOf(ref)), day }))
      return out
    },
  })
}
