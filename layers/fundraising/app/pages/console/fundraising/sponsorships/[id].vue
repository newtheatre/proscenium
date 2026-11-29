<!-- Sponsorship (C12, FR-30, FR-31): its state with the next step (agree, or renew once agreed),
     its terms, the benefits checklist and the terms before and after it. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { Benefit, Sponsorship } from '../../../../composables/useSponsorshipText'

const { t } = useT()
const text = useSponsorshipText()
const { money } = useMoneyText()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<{ sponsorship: Sponsorship, benefits: Benefit[], canManage: boolean }>(() => `/api/fundraising/sponsorships/${id.value}`, { key: `fundraising:sponsorship:${id.value}` })
const s = computed(() => data.value?.sponsorship)
const editing = ref<Sponsorship | undefined>(undefined)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

async function act(run: () => Promise<unknown>, done: string) {
  refusal.value = null
  try {
    await run()
    toast.add({ title: t(done), color: 'success' })
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const step = (to: 'agree' | 'withdraw') => act(() => $api(`/api/fundraising/sponsorships/${id.value}` as string, { method: 'PATCH', body: { step: to } }), `fundraising.sponsorship.moved.${to}`)
async function renew() {
  refusal.value = null
  try {
    const made = await $api<{ sponsorshipId: string }>(`/api/fundraising/sponsorships/${id.value}/renew` as string, { method: 'POST', headers: { 'idempotency-key': crypto.randomUUID() }, body: {} })
    toast.add({ title: t('fundraising.sponsorship.renewed'), color: 'success' })
    await navigateTo(`/console/fundraising/sponsorships/${made.sponsorshipId}`)
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}

const RENEWABLE = ['agreed', 'active', 'ended', 'lapsed']
const primary = computed(() => {
  if (!s.value || !data.value?.canManage) return undefined
  if (s.value.state === 'proposed') return { label: t('fundraising.sponsorship.step.agree'), run: () => step('agree') }
  if (RENEWABLE.includes(s.value.state) && !s.value.renewedById) return { label: t('fundraising.sponsorship.step.renew'), run: renew }
  return undefined
})
const actions = computed<DropdownMenuItem[][]>(() => {
  if (!s.value || !data.value?.canManage) return []
  const groups: DropdownMenuItem[][] = []
  if (s.value.state !== 'withdrawn' && s.value.state !== 'lapsed') groups.push([{ label: t('fundraising.sponsorship.edit'), icon: 'i-lucide-pencil', onSelect: () => { editing.value = s.value } }])
  if (s.value.state === 'proposed' || s.value.state === 'agreed') groups.push([{ label: t('fundraising.sponsorship.step.withdraw'), icon: 'i-lucide-circle-x', color: 'error', onSelect: () => { void step('withdraw') } }])
  return groups
})
const summary = computed(() => s.value
  ? [
      { label: t('fundraising.sponsorship.gives'), value: text.gives(s.value) },
      { label: t('fundraising.sponsorship.covers-label'), value: text.covers(s.value) },
      { label: t('fundraising.sponsorship.term'), value: text.term(s.value) },
      { label: t('fundraising.sponsorship.level'), value: s.value.level ?? t('fundraising.sponsorship.no-level') },
      ...(s.value.amountMinor ? [{ label: t('fundraising.sponsorship.received'), value: money(s.value.receivedMinor, s.value.currency) }] : []),
    ]
  : [])
const tabs = computed(() => [{ id: 'benefits', label: t('fundraising.sponsorship.benefits') }, { id: 'details', label: t('fundraising.sponsorship.details') }])
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <PageRecord
      v-if="s"
      :title="s.sponsorName"
      :status="text.state(s)"
      :primary="primary"
      :actions="actions"
      :summary="summary"
      record-type="fundraising.sponsorship"
      :record-id="s.id"
      :tabs="tabs"
      :trail="[{ label: t('fundraising.navigation.sponsorships.label'), to: '/console/fundraising/sponsorships' }]"
      @primary="primary?.run()"
    >
      <template #tab-benefits>
        <RefusalNotice :refusal="refusal" />
        <FundraisingSponsorshipBenefits
          :sponsorship="s"
          :benefits="data?.benefits ?? []"
          :can-manage="!!data?.canManage"
          @changed="refresh()"
        />
      </template>
      <template #tab-details>
        <FundraisingSponsorshipDetails :sponsorship="s" />
      </template>
    </PageRecord>
    <FundraisingSponsorshipDialog
      :sponsorship="editing"
      @close="editing = undefined"
      @saved="refresh()"
    />
  </DataBoundary>
</template>
