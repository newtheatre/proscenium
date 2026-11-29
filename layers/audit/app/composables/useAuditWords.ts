// How the audit screens put a change into words: who made it, what it did to which record, and
// what ran it. Codes with no label of their own (a job's name, a route) are shown as they are.
import type { Activity, ActivityEntry } from '../../shared/activity'

export function useAuditWords() {
  const { t, te } = useT()
  const { nameOf } = useModuleWords()
  const label = (key: string, fallback: string) => (te(key) ? t(key) : fallback)

  const who = (c: Pick<Activity, 'who' | 'actorKind'>) => c.who?.name ?? label(`audit.actor.${c.actorKind}`, c.actorKind)
  const action = (code: string) => label(`audit.actions.${code}`, code)
  const recordType = (type: string) => {
    const [module, ...rest] = type.split('.')
    const plain = rest.join(' ') || type
    return label(`${module}.records.${rest.join('.')}`, plain.charAt(0).toUpperCase() + plain.slice(1))
  }
  const ability = (code: string) => {
    const [module, ...rest] = code.split('.')
    return label(`${module}.abilities.${rest.join('.')}.label`, code)
  }
  /** "Changed: Production Hamlet", or the record's type and id when its module names no title. */
  const entry = (e: ActivityEntry) => {
    if (!e.recordType) return action(e.action)
    return t('audit.entry', { action: action(e.action), type: recordType(e.recordType), record: e.title ?? e.recordId ?? '' })
  }
  /** One line for a change: its first entry, else the ability used, else what ran it. */
  const headline = (c: Activity) => {
    const first = c.entries.find(e => e.recordType) ?? c.entries[0]
    if (first) return entry(first)
    if (c.ability) return ability(c.ability)
    return c.source ?? t(`audit.source-kinds.${c.sourceKind}`)
  }
  const sourceKind = (kind: string) => label(`audit.source-kinds.${kind}`, kind)
  const allowedBy = (code: string | null) => (code ? label(`audit.allowed-by.${code}`, code) : t('audit.allowed-by.none'))
  const moduleName = (id: string | null) => (id ? nameOf(id) : t('audit.no-module'))
  /** "added and changed" for a table's verbs. */
  const verbs = (letters: string) => new Intl.ListFormat('en-GB', { type: 'conjunction' }).format([...letters].map(v => t(`audit.verbs.${v}`)))
  return { who, action, recordType, ability, entry, headline, sourceKind, allowedBy, moduleName, verbs }
}
