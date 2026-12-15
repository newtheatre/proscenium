// Closing the builder's layer: the last change is saved first, and a change that cannot be saved
// (the save failed, or somebody else changed the form) is never dropped without the person saying so.
import type { FormBuilder } from './useFormBuilder'

export function useFormsLayerLeave(builder: Pick<FormBuilder, 'flush' | 'state'>, name: () => string) {
  const { t } = useT()
  const { confirm } = useConfirm()
  const leaving = ref(false)
  /** Resolves true when the layer may close: at once once everything is saved, otherwise only if the person chooses to lose the change. */
  async function leave(): Promise<boolean> {
    if (leaving.value) return false
    leaving.value = true
    try {
      await builder.flush()
      if (builder.state.value === 'saved') return true
      return await confirm({
        verb: t('forms.screens.layer.unsaved-verb'),
        thing: t('forms.screens.layer.unsaved-thing', { name: name() }),
        consequence: t(builder.state.value === 'stale' ? 'forms.screens.layer.unsaved-stale' : 'forms.screens.layer.unsaved-failed'),
        button: t('forms.screens.layer.unsaved-button'),
      })
    }
    finally {
      leaving.value = false
    }
  }
  return { leave, leaving }
}
