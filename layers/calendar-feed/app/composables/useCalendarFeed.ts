// The person's calendar address (C-70, CF1): made the first time it is asked for, copied, and replaced
// only once confirmed, since the old address stops working at once and cannot be brought back.
export function useCalendarFeed() {
  const { t } = useT()
  const write = useAct()
  const { toRefusal } = useRefusal()
  const { confirm } = useConfirm()
  const toast = useToast()
  const address = ref<string | null>(null)
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

  async function fetchAddress(reset: boolean): Promise<void> {
    refusal.value = null
    try {
      address.value = (await write<{ url: string }>(`/api/calendar-feed/me${reset ? '/reset' : ''}`, { method: 'POST', body: {} })).url
      if (reset) toast.add({ title: t('calendar-feed.panel.reset-done'), color: 'success' })
    }
    catch (e) {
      refusal.value = toRefusal(e)
    }
  }

  async function reset(): Promise<void> {
    const sure = await confirm({ verb: t('calendar-feed.panel.reset-verb'), thing: t('calendar-feed.panel.reset-thing'), consequence: t('calendar-feed.panel.reset-consequence'), button: t('calendar-feed.panel.reset-button') })
    if (sure) await fetchAddress(true)
  }

  async function copy(): Promise<void> {
    if (!address.value) return
    try {
      await navigator.clipboard.writeText(address.value)
      toast.add({ title: t('calendar-feed.panel.copied'), color: 'success' })
    }
    catch {
      toast.add({ title: t('calendar-feed.panel.copy-failed'), color: 'error' })
    }
  }

  // A webcal address opens the calendar app on a phone or a Mac and subscribes in one press; Google
  // Calendar takes the same address through its own "add by URL" link.
  const subscribe = computed(() => address.value?.replace(/^https?:/, 'webcal:') ?? null)
  const google = computed(() => subscribe.value ? `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(subscribe.value)}` : null)

  return { address, subscribe, google, refusal, show: () => fetchAddress(false), reset, copy }
}
