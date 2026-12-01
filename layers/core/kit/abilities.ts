// Abilities, record types and facts (Abilities registry tab). Roles, grants and the permission
// screens belong to identity; this is the format they read.
import { DeclarationError } from './refusal'

/**
 * A record type. Most have a table; one without a table has a fixed set of ids instead, such as
 * core.branding with the one id `site`, or takes its ids from a data point's contributions, as
 * practice scenarios do. Its resolver gives the label, the address and the parent. Its owner is a
 * column of its own table, or `ownerVia`, the column holding its parent's id, for the parent's owner.
 */
export type RecordDecl = { parent?: string, owner?: string, ownerVia?: string } & ({ table: string, ids?: undefined, point?: undefined } | { table?: undefined, ids: readonly string[], point?: undefined } | { table?: undefined, ids?: undefined, point: string })
export interface AbilityDecl {
  /** The record type it acts on. Without it the ability is site-wide only. */
  on?: string
  risk?: 'normal' | 'privileged'
  owner?: 'ignored' | 'grants' | 'refuses'
  /**
   * Abilities that come with this one: the module's own by short name (`order.view`), or another
   * module's by full id (`core.account.find`). Another module's must be impliable, of risk normal,
   * and owned by core or a module this one lists under `requires`; the registry checks.
   */
  implies?: string[]
  /**
   * Another module's ability may imply this one. Whoever holds an ability that implies it, at any
   * reach (site, module, record or fact), then holds it too, with no record. Only an ability of risk
   * normal with no record type may say so.
   */
  impliable?: boolean
  /** true: using it writes an audit entry. 'read': reads under it are audited too. */
  audit?: boolean | 'read'
  assurance?: 'basic' | 'strong'
  /** Within how long the person must have re-asserted who they are: a duration, or true for the site's default. */
  fresh?: string | boolean
  grantAt?: ('site' | 'module' | 'record')[]
}
export interface FactDecl {
  on?: string
  standing?: boolean
  /**
   * Abilities mapped to the fact the first time its module is switched on, so a fresh install works
   * before anyone edits the facts: the module's own or core's, of risk normal. From then on the
   * mapping is the theatre's, and a fact it has emptied is left empty.
   */
  defaults?: readonly string[]
  /**
   * The theatre may map the fact to abilities for one named record of its `on` type, such as one
   * competency; the fact is then judged against that record whatever record the ability is used on.
   */
  pin?: boolean
}

const KEBAB = '[a-z][a-z0-9]*(?:-[a-z0-9]+)*'

export const record = (d: RecordDecl): RecordDecl => d

export function ability(d: AbilityDecl = {}): Required<Pick<AbilityDecl, 'risk' | 'owner' | 'audit' | 'assurance' | 'fresh'>> & AbilityDecl {
  const privileged = d.risk === 'privileged'
  return {
    ...d,
    risk: d.risk ?? 'normal',
    owner: d.owner ?? 'ignored',
    audit: d.audit ?? true,
    assurance: d.assurance ?? (privileged ? 'strong' : 'basic'),
    fresh: d.fresh ?? privileged,
  }
}

export const fact = (d: FactDecl = {}): FactDecl => d

/** The full id of an `implies` entry: a short name is the module's own, a full id (two dots) another module's. */
export function impliedAbility(module: string, entry: string): string {
  return entry.split('.').length > 2 ? entry : `${module}.${entry}`
}

function prefixed<M extends string, T>(module: M, kind: string, pattern: RegExp, entries: Record<string, T>): Record<string, T> {
  const out: Record<string, T> = {}
  for (const [short, value] of Object.entries(entries)) {
    if (!pattern.test(short)) throw new DeclarationError(`${kind}.${short}`, `breaks the naming rule for ${kind}`)
    out[`${module}.${short}`] = value
  }
  return out
}

/** Record types: `<module>.<noun>`, singular. */
export function defineRecords<const M extends string, const R extends Record<string, RecordDecl>>(module: M, records: R): { [K in keyof R & string as `${M}.${K}`]: R[K] } {
  return prefixed(module, 'records', new RegExp(`^${KEBAB}$`), records) as any
}

/** Abilities: `<module>.<record>.<verb>`. */
export function defineAbilities<const M extends string, const A extends Record<string, AbilityDecl>>(module: M, abilities: A): { [K in keyof A & string as `${M}.${K}`]: A[K] } {
  const out = prefixed(module, 'abilities', new RegExp(`^${KEBAB}\\.${KEBAB}$`), abilities)
  for (const [key, decl] of Object.entries(out)) {
    for (const implied of decl.implies ?? []) {
      const full = impliedAbility(module, implied)
      if (full.startsWith(`${module}.`) && full !== `${module}.${implied}`) throw new DeclarationError(`abilities.${key}.implies`, `name ${module}'s own "${implied}" by its short name`)
      // Another module's ability is checked by the registry, which knows every module.
      if (full === `${module}.${implied}` && !(implied in abilities)) throw new DeclarationError(`abilities.${key}.implies`, `"${implied}" is not an ability of ${module}`)
    }
    // An impliable ability comes with its implier at any reach, with no record, so it may neither be
    // privileged nor guard sight of a record.
    if (decl.impliable && decl.risk === 'privileged') throw new DeclarationError(`abilities.${key}.impliable`, 'only an ability of risk normal may be implied by another module')
    if (decl.impliable && decl.on) throw new DeclarationError(`abilities.${key}.impliable`, 'an ability on a record type cannot be impliable')
    // A privileged ability may skip freshness only when it reads and its reads are audited; one that
    // changes anything always needs a fresh sign-in.
    if (decl.risk === 'privileged' && decl.fresh === false && decl.audit !== 'read') throw new DeclarationError(`abilities.${key}.fresh`, "a privileged ability needs a fresh sign-in, unless it only reads and says audit: 'read'")
  }
  return out as any
}

/** Facts: `<module>.<name>`, authority that follows from a record. Resolver: server/facts/<name>.ts. */
export function defineFacts<const M extends string, const F extends Record<string, FactDecl>>(module: M, facts: F): { [K in keyof F & string as `${M}.${K}`]: F[K] } {
  return prefixed(module, 'facts', new RegExp(`^${KEBAB}$`), facts) as any
}
