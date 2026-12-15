// The "closes when" references a template item or task can carry (part 3), as choices for a dropdown.
interface Named { id: string, name: string }
type Translate = (key: string, values?: Record<string, string | number>) => string

const FIXED = ['core:published', 'core:poster', 'box-office:on-sale', 'licence:secured', 'licence:return-sent', 'reports:all-submitted', 'call:technical', 'call:dress', 'document:productions.risk-assessment']

export function ruleLabel(ref: string, positions: readonly Named[], t: Translate): string {
  if (ref.startsWith('team:')) return t('productions.rules.team', { position: positions.find(p => p.id === ref.slice('team:'.length))?.name ?? '' })
  if (ref.startsWith('call:')) return t('productions.rules.call', { kind: ref.slice('call:'.length) })
  if (ref.startsWith('document:')) return t('productions.rules.document')
  return t(`productions.rules.${ref.replace(':', '.')}`)
}

export function ruleChoices(positions: readonly Named[], t: Translate): { value: string, label: string }[] {
  return [...FIXED, ...positions.map(p => `team:${p.id}`)].map(value => ({ value, label: ruleLabel(value, positions, t) }))
}
