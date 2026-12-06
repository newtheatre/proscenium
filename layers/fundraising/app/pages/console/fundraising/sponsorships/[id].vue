<!-- Sponsorship (C12, FR-30 to FR-33): its state with the next step (agree; record a payment while one is owed; renew),
     its terms, the benefits checklist, its money (by invoice, or banked), its logo and the terms either side. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { BankPayment } from '../../../../components/FundraisingPaymentList.vue'
import type { Benefit, Sponsorship } from '../../../../composables/useSponsorshipText'

interface Money { byInvoice: boolean, payments: BankPayment[], accounts: { id: string, label: string }[] }

const { t } = useT()
const text = useSponsorshipText()
const { money } = useMoneyText()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const { confirm } = useConfirm()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<{ sponsorship: Sponsorship, benefits: Benefit[], canManage: boolean, logo: { url: string, alt: string | null } | null } & Money>(() => `/api/fundraising/sponsorships/${id.value}`, { key: `fundraising:sponsorship:${id.value}` })
const s = computed(() => data.value?.sponsorship)
const editing = ref<Sponsorship | undefined>(undefined)
const paying = ref(false)
const owed = computed(() => s.value ? s.value.amountMinor - s.value.receivedMinor : 0)
const takesPayment = computed(() => !!data.value?.canManage && !data.value.byInvoice && ['agreed', 'active', 'ended'].includes(s.value?.state ?? '') && owed.value > 0)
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
async function withdraw() {
  if (await confirm({ verb: t('fundraising.sponsorship.step.withdraw'), thing: t('fundraising.sponsorship.withdraw-thing', { sponsor: s.value!.sponsorName }), consequence: t('fundraising.sponsorship.withdraw-consequence'), button: t('fundraising.sponsorship.withdraw-button') })) await step('withdraw')
}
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
const renewable = computed(() => !!s.value && !!data.value?.canManage && RENEWABLE.includes(s.value.state) && !s.value.renewedById)
// While the sponsor still owes money banked here, recording it is the next step; renewing waits in the menu.
const primary = computed(() => {
  if (!s.value || !data.value?.canManage) return undefined
  if (s.value.state === 'proposed') return { label: t('fundraising.sponsorship.step.agree'), run: () => step('agree') }
  if (takesPayment.value) return { label: t('fundraising.grant.record-payment'), run: () => { paying.value = true } }
  if (renewable.value) return { label: t('fundraising.sponsorship.step.renew'), run: renew }
  return undefined
})
const actions = computed<DropdownMenuItem[][]>(() => {
  if (!s.value || !data.value?.canManage) return []
  const groups: DropdownMenuItem[][] = []
  if (s.value.state !== 'withdrawn' && s.value.state !== 'lapsed') groups.push([{ label: t('fundraising.sponsorship.edit'), icon: 'i-lucide-pencil', onSelect: () => { editing.value = s.value } }])
  if (takesPayment.value && renewable.value) groups.push([{ label: t('fundraising.sponsorship.step.renew'), icon: 'i-lucide-refresh-ccw', onSelect: () => { void renew() } }])
  if (s.value.state === 'proposed' || s.value.state === 'agreed') groups.push([{ label: t('fundraising.sponsorship.step.withdraw'), icon: 'i-lucide-circle-x', color: 'error', onSelect: () => { void withdraw() } }])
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
const tabs = computed(() => [
  { id: 'benefits', label: t('fundraising.sponsorship.benefits') },
  ...(s.value?.amountMinor ? [{ id: 'money', label: t('fundraising.sponsorship.money') }] : []),
  { id: 'details', label: t('fundraising.sponsorship.details') },
])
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
      <template
        v-if="refusal"
        #notice
      >
        <RefusalNotice :refusal="refusal" />
      </template>
      <template #tab-benefits>
        <FundraisingSponsorshipBenefits
          :sponsorship="s"
          :benefits="data?.benefits ?? []"
          :can-manage="!!data?.canManage"
          @changed="refresh()"
        />
      </template>
      <template #tab-money>
        <UAlert
          v-if="data?.byInvoice"
          variant="subtle"
          icon="i-lucide-file-text"
          :title="t(s.invoiceId ? 'fundraising.sponsorship.invoiced' : 'fundraising.sponsorship.invoice-drafted')"
          :description="t('fundraising.sponsorship.invoice-help')"
          :actions="s.invoiceId ? [{ label: t('fundraising.sponsorship.open-invoice'), to: `/console/invoicing/invoices/${s.invoiceId}`, color: 'neutral', variant: 'outline' }] : []"
        />
        <FundraisingPaymentList
          v-else
          :payments="data?.payments ?? []"
          :empty-help="t('fundraising.sponsorship.payments-empty-help')"
        />
      </template>
      <template #tab-details>
        <div class="space-y-8">
          <FundraisingSponsorshipDetails :sponsorship="s" />
          <FundraisingPicture
            v-if="s.acknowledge"
            kind="sponsor-logo"
            :endpoint="`/api/fundraising/sponsorships/${s.id}/logo`"
            :owner-id="s.id"
            :default-alt="t('fundraising.sponsor-logo.default-alt', { sponsor: s.sponsorName })"
            :picture="data?.logo ?? null"
            :can-manage="!!data?.canManage && s.state !== 'withdrawn' && s.state !== 'lapsed'"
            @changed="refresh()"
          />
        </div>
      </template>
    </PageRecord>
    <FundraisingPaymentDialog
      v-if="s"
      v-model:open="paying"
      kind="sponsorship"
      :record-id="s.id"
      :owed-minor="owed"
      :currency="s.currency"
      :accounts="data?.accounts ?? []"
      @saved="refresh()"
    />
    <FundraisingSponsorshipDialog
      :sponsorship="editing"
      @close="editing = undefined"
      @saved="refresh()"
    />
  </DataBoundary>
</template>
