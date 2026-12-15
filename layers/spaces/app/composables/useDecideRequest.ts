// Deciding a request (rule A4) from the queue or the booking's page: a plain request is confirmed at
// once with Undo; a decline, a bump, a series, an outside room or a note goes through the dialog.
import type { DecideRow } from '../components/SpacesDecideDialog.vue'

export function useDecideRequest(decided: () => Promise<unknown>) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { offer } = useUndo()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const deciding = ref<{ row: DecideRow, verb: 'confirm' | 'decline' } | null>(null)
  const open = computed({ get: () => !!deciding.value, set: (v: boolean) => { if (!v) deciding.value = null } })

  async function confirmNow(row: DecideRow) {
    try {
      await $api(`/api/spaces/bookings/${row.id}/confirm`, { method: 'POST', body: {} })
      offer(t('spaces.requests.confirmed-soon', { name: row.bookedForName }), async () => {
        await $api(`/api/spaces/bookings/${row.id}/undo-confirm`, { method: 'POST', body: {} })
        await decided()
      })
      await decided()
    }
    catch (e) {
      const refused = toRefusal(e)
      toast.add({ title: refused.reason, description: refused.remedy, color: 'error' })
    }
  }

  /** `withNote` opens the dialog for a plain request too, to send the booker a note. */
  function start(row: DecideRow, verb: 'confirm' | 'decline', withNote = false): Promise<void> | void {
    if (verb === 'confirm' && row.plain && !withNote) return confirmNow(row)
    deciding.value = { row, verb }
  }

  return { deciding, open, start }
}
