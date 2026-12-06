// Undo beats confirm: where an act can be reversed, do it at once and offer Undo for ten seconds.
// `offer` is the toast that says an act is done; its Undo runs the reverse act, then says whether
// that worked. Use it in place of a plain success toast wherever the reverse act exists.
import type { Ref } from 'vue'
import type { RefusalView } from '../utils/refusal'

const UNDO_SECONDS = 10 // not-policy: the specification's ten seconds

export interface UndoableAct {
  run: () => Promise<unknown>
  done: string
  undo?: () => Promise<unknown> | unknown
  refresh?: () => Promise<unknown> | unknown
  /** Where the screen shows a refusal; without it the refusal is a toast. */
  refused?: Ref<RefusalView | null>
}

export function useUndo() {
  const toast = useToast()
  const { toRefusal } = useRefusal()
  return {
    offer,
    /** Runs an act, refreshes, and says it is done with Undo when `undo` is given; a refusal is shown, never thrown. */
    async act({ run, done, undo, refresh, refused }: UndoableAct): Promise<boolean> {
      if (refused) refused.value = null
      try {
        await run()
      }
      catch (e) {
        const r = toRefusal(e)
        if (refused) refused.value = r
        else toast.add({ title: r.reason, description: r.remedy, color: 'error' })
        return false
      }
      await refresh?.()
      offer(done, undo && (async () => (await undo(), await refresh?.())))
      return true
    },
  }

  function offer(message: string, undo?: () => Promise<unknown> | unknown, description?: string) {
    toast.add({
      title: message,
      description,
      color: 'success',
      ...(undo
        ? {
            duration: UNDO_SECONDS * 1000, // not-policy: seconds to milliseconds
            actions: [{
              label: translate('core.undo.button'),
              icon: 'i-lucide-undo-2',
              color: 'neutral' as const,
              variant: 'outline' as const,
              onClick: async () => {
                try {
                  await undo()
                  toast.add({ title: translate('core.undo.done'), color: 'neutral' })
                }
                catch (e) {
                  toast.add({ title: translate('core.undo.failed'), description: toRefusal(e).reason, color: 'error' })
                }
              },
            }],
          }
        : {}),
    })
  }
}
