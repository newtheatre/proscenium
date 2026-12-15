// How the audit screens put a change into words: who made it, what it did to which record, and
// what ran it. Codes with no label of their own (a job's name, a route) are shown as they are.
import type { Activity, ActivityEntry, FieldChange } from '../../shared/activity'

export function useAuditWords() {
  const { t, te } = useT()
  const { nameOf, listOf: list } = useModuleWords()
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
  const value = (v: unknown) => (v === null || v === undefined || v === '' ? t('audit.change.empty') : String(v))
  /** "title and status from draft to published": values only where the kit kept them. */
  const changes = (recordType: string | null, fields: readonly FieldChange[]) => {
    const name = (field: string) => {
      const key = `${(recordType ?? '').split('.')[0]}.history-fields.${field}`
      return te(key) ? t(key) : field.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase()
    }
    return list(fields.map(c => ('to' in c ? t('audit.change.from-to', { field: name(c.field), from: value(c.from), to: value(c.to) }) : name(c.field))))
  }
  // A kind with a capital past its first word (Gift Aid claim) is a name, kept as written.
  const typeInSentence = (type: string) => {
    const said = recordType(type)
    return /\s\p{Lu}/u.test(said) ? said : inSentence(said)
  }
  /** "Changed production: Hamlet", or the record's id when its module names no title; then the fields it changed. */
  const entry = (e: ActivityEntry) => {
    const record = e.title ?? e.recordId
    const said = !e.recordType
      ? action(e.action)
      : t(record ? 'audit.entry' : 'audit.entry-untitled', { action: action(e.action), type: typeInSentence(e.recordType), record: record ?? '' })
    return e.changes?.length ? t('audit.entry-changes', { entry: said, changes: changes(e.recordType, e.changes) }) : said
  }
  /** One line for a change: its first entry, else the ability used, else what ran it. */
  const headline = (c: Activity) => {
    const first = c.entries.find(e => e.recordType) ?? c.entries[0]
    if (first?.action === 'refuse' && !first.recordType && c.ability) return t('audit.refused', { ability: ability(c.ability) })
    if (first) return entry(first)
    if (c.ability) return ability(c.ability)
    return c.source ?? t(`audit.source-kinds.${c.sourceKind}`)
  }
  const sourceKind = (kind: string) => label(`audit.source-kinds.${kind}`, kind)
  const allowedBy = (code: string | null) => (code ? label(`audit.allowed-by.${code}`, code) : t('audit.allowed-by.none'))
  const moduleName = (id: string | null) => (id ? nameOf(id) : t('audit.no-module'))
  /** "added and changed" for a table's verbs. */
  const verbs = (letters: string) => list([...letters].map(v => t(`audit.verbs.${v}`)))
  return { who, action, recordType, ability, entry, changes, headline, sourceKind, allowedBy, moduleName, verbs }
}
