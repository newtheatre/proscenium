// The labelled choices of a list's fields (S6, S7): side, join mode, basis and the double opt-in override.
import { JOIN_MODES, SIDES, type Side } from '../../shared/codes'
import { basesFor } from '../../shared/views'

export function useListChoices() {
  const { t } = useT()
  const sides = computed(() => SIDES.map(value => ({ value, label: t(`communications.lists.side.${value}`) })))
  const joinModes = computed(() => JOIN_MODES.map(value => ({ value, label: t(`communications.lists.join.${value}`) })))
  const bases = (side: Side) => basesFor(side).map(value => ({ value, label: t(`communications.lists.basis.${value}`) }))
  const optIns = computed(() => [
    { value: 'default', label: t('communications.lists.opt-in.default') },
    { value: 'on', label: t('communications.lists.opt-in.on') },
    { value: 'off', label: t('communications.lists.opt-in.off') },
  ])
  return { sides, joinModes, bases, optIns }
}
