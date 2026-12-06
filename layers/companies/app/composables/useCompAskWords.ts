// How an ask for complimentary tickets reads (part 13): its state as a badge, for staff and contacts alike.
import type { CompAskState } from '../../shared/views'

const TONES = { requested: 'info', approved: 'info', issued: 'success', declined: 'danger', withdrawn: 'neutral' } as const

export function useCompAskWords() {
  const { t } = useT()
  const askBadge = (state: CompAskState) => ({ tone: TONES[state], label: t(`companies.comps.asks.states.${state}`) })
  return { askBadge }
}
