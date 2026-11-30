// A warning in words: its kind, or for W7 the person and what holds them, when the reader may see names.
import type { Warning } from '../../shared/warnings'

export function useWarningWords() {
  const { t } = useT()
  return (w: Pick<Warning, 'kind' | 'with' | 'elsewhere'>) => w.kind === 'two-places' && w.with.label && w.elsewhere
    ? t('programme-planning.warnings.two-places-named', { name: w.with.label, what: t(w.elsewhere.labelKey) })
    : t(`programme-planning.warnings.${w.kind}`)
}
