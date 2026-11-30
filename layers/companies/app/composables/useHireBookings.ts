// CO-14: a hire's room bookings, linking one found by searching Spaces and taking one off.
import { watchDebounced } from '@vueuse/core'
import type { HireBookingRow, HireBookings } from '../../shared/views'

export async function useHireBookings(engagementId: () => string) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { toRefusal } = useRefusal()
  const { offer } = useUndo()
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  const base = () => `/api/companies/engagements/${engagementId()}/bookings`
  const fetched = await useAPI<HireBookings>(base, { key: `companies:hire-bookings:${engagementId()}` })

  const search = ref('')
  const found = ref<HireBookingRow[]>([])
  const searching = ref(false)
  watchDebounced(search, async (q) => {
    searching.value = true
    try {
      found.value = (await $api<{ bookings: HireBookingRow[] }>(`${base()}/linkable`, { query: { q } })).bookings
    }
    catch {
      found.value = []
    }
    finally {
      searching.value = false
    }
  }, { debounce: 250, immediate: true }) // not-policy: typing pause before a search

  async function write(path: string, method: 'POST' | 'DELETE', body: Record<string, unknown>, done: string): Promise<boolean> {
    refusal.value = null
    try {
      await $api(`${base()}${path}` as string, { method, body })
      await fetched.refresh()
      offer(done)
      return true
    }
    catch (e) {
      refusal.value = toRefusal(e)
      return false
    }
  }
  const link = (b: HireBookingRow) => write('', 'POST', { bookingId: b.bookingId }, t('companies.hire-bookings.linked', { title: b.title }))
  const unlink = (b: HireBookingRow) => write(`/${b.bookingId}`, 'DELETE', {}, t('companies.hire-bookings.unlinked', { title: b.title }))

  return { ...fetched, refusal, search, found, searching, link, unlink }
}
