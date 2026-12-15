// Release unpaid no-shows (Matt, 2026-11-18), from the door list or the door itself: each unpaid
// reservation's seats go to people waiting. Undo seats them again where the seats are still free.

interface Released { released: string[], refused: { orderId: string, reference: string, reason: string }[] }

/** `route` is the performance's door route; `refresh` reloads what the screen shows. */
export function useReleaseUnpaid(route: () => string, refresh: () => Promise<unknown>) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const toast = useToast()
  const { toRefusal } = useRefusal()
  const { confirm } = useConfirm()
  const { offer } = useUndo()
  const releasing = ref(false)

  function told({ released, refused }: Released): void {
    if (refused.length) toast.add({ title: t('box-office.door.release.refused', { count: refused.length }), description: refused.map(r => `${r.reference}: ${r.reason}`).join(' '), color: 'warning' })
    if (!released.length) {
      if (!refused.length) toast.add({ title: t('box-office.door.release.none'), color: 'neutral' })
      return
    }
    offer(t('box-office.door.release.done', { count: released.length }), async () => {
      for (const orderId of released) await $api(`/api/box-office/orders/${encodeURIComponent(orderId)}/reinstate`, { method: 'POST', body: {} })
      await refresh()
    })
  }

  async function releaseUnpaid(): Promise<void> {
    if (!await confirm({ verb: t('box-office.door.release.verb'), thing: t('box-office.door.release.thing'), consequence: t('box-office.door.release.consequence'), button: t('box-office.door.release.button') })) return
    releasing.value = true
    try {
      const answer = await $api<Released>(`${route()}/release-unpaid`, { method: 'POST', body: {} })
      await refresh()
      told(answer)
    }
    catch (e) {
      const refusal = toRefusal(e)
      toast.add({ title: refusal.reason, description: refusal.remedy, color: 'error' })
    }
    finally {
      releasing.value = false
    }
  }

  return { releasing, releaseUnpaid }
}
