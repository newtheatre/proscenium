// The access scheme line on Check and pay (BO-19): the buyer's own application and switches when
// signed in, read from My account's route; otherwise whether the scheme is open, from public settings.
import { accessAtCheckout, type AccessFacts } from '../utils/accessAtCheckout'

interface MyAccess { enabled: boolean, name?: string, application?: { status: NonNullable<AccessFacts['status']> } | null, sharing?: { id: string, on: boolean }[] }

export function useAccessAtCheckout() {
  const { viewer } = useViewer()
  const { data: settings } = usePublicSettings()
  const { $api } = useNuxtApp()
  const mine = ref<MyAccess | null>(null)
  watch(() => viewer.value.signedIn, async (signedIn) => {
    mine.value = signedIn ? await $api<MyAccess>('/api/core/me/access').catch(() => null) : null
  }, { immediate: true })
  const state = computed(() => mine.value
    ? accessAtCheckout({ enabled: mine.value.enabled, status: mine.value.application?.status ?? null, sharing: mine.value.sharing })
    : accessAtCheckout({ enabled: settings.value?.['core.access-scheme.enabled']?.value === true }))
  const name = computed(() => mine.value?.name ?? String(settings.value?.['core.access-scheme.name']?.value ?? ''))
  return { state, name }
}
