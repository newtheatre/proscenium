import type { AllocationRow, GuestPlaces, GuestRow } from '../../shared/views'
import { guestPhase } from '../utils/guestPhase'

/** An engagement's guest places (CO-27, CO-28): naming opens a dialog, withdrawing asks first. */
export async function useGuestPlaces(engagementId: () => string) {
  const { t } = useT()
  const { $api } = useNuxtApp()
  const { confirm } = useConfirm()
  const { toRefusal } = useRefusal()
  const toast = useToast()
  const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
  const fetched = await useAPI<GuestPlaces>(() => `/api/companies/engagements/${engagementId()}/guests`, { key: `companies:guests:${engagementId()}` })
  const now = ref(Date.now())

  /** Whether the viewer may still name or withdraw on these places: contacts until the deadline, the box office while not released. */
  const open = (a: AllocationRow) => fetched.data.value?.canManage ? a.state !== 'released' : a.state === 'open' && a.namesDueAt > now.value

  async function withdraw(guest: GuestRow) {
    if (!await confirm({ verb: t('companies.guests.withdraw'), thing: guest.name, consequence: t('companies.guests.withdraw-consequence') })) return
    refusal.value = null
    try {
      await $api(`/api/companies/guests/${guest.id}/withdraw` as string, { method: 'POST', body: {} })
      await fetched.refresh()
      toast.add({ title: t('companies.guests.withdrawn', { name: guest.name }), color: 'success' })
    }
    catch (e) {
      refusal.value = toRefusal(e)
    }
  }

  return { ...fetched, refusal, open, withdraw, phase: (a: AllocationRow) => guestPhase(a, now.value) }
}
