<!-- Grant application (screen 28, FR-49 to FR-51): its state with the next step, the money asked,
     awarded and received, the payments, the reports the award owes and its details. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { BankPayment } from '../../../../components/FundraisingPaymentList.vue'
import type { GrantDialogStep } from '../../../../components/FundraisingGrantStepDialog.vue'
import { FINISHED_GRANTS, type Grant, type GrantFile, type GrantReport } from '../../../../composables/useGrantText'

const { t } = useT()
const text = useGrantText()
const { money } = useMoneyText()
const { day, dateTime } = useDates()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const toast = useToast()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<{ grant: Grant, reports: GrantReport[], files: GrantFile[], payments: BankPayment[], accounts: { id: string, label: string }[], canManage: boolean }>(() => `/api/fundraising/grants/${id.value}`, { key: `fundraising:grant:${id.value}` })
const g = computed(() => data.value?.grant)
const editing = ref<Grant | undefined>(undefined)
const stepping = ref<GrantDialogStep | null>(null)
const paying = ref(false)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

async function draft() {
  refusal.value = null
  try {
    await $api(`/api/fundraising/grants/${id.value}` as string, { method: 'PATCH', body: { step: 'draft' } })
    toast.add({ title: t('fundraising.grant.moved.draft'), color: 'success' })
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const NEXT: Partial<Record<Grant['state'], GrantDialogStep | 'draft'>> = { planned: 'draft', drafting: 'submit', submitted: 'award', awarded: 'close' }
const primary = computed(() => {
  const next = g.value && data.value?.canManage ? NEXT[g.value.state] : undefined
  if (!next) return undefined
  if (next === 'close' && g.value!.receivedMinor < (g.value!.awardedMinor ?? 0) && data.value?.accounts.length) return { label: t('fundraising.grant.record-payment'), run: () => { paying.value = true } }
  return { label: t(`fundraising.grant.step.${next}`), run: () => next === 'draft' ? draft() : (stepping.value = next) }
})
const actions = computed<DropdownMenuItem[][]>(() => {
  if (!g.value || !data.value?.canManage || FINISHED_GRANTS.includes(g.value.state)) return []
  const groups: DropdownMenuItem[][] = [[{ label: t('fundraising.grant.edit'), icon: 'i-lucide-pencil', onSelect: () => { editing.value = g.value } }]]
  if (g.value.state === 'submitted') groups.push([{ label: t('fundraising.grant.step.decline'), icon: 'i-lucide-thumbs-down', onSelect: () => { stepping.value = 'decline' } }])
  if (g.value.state === 'awarded') {
    groups.push([
      { label: t('fundraising.grant.record-payment'), icon: 'i-lucide-banknote', disabled: !data.value.accounts.length, onSelect: () => { paying.value = true } },
      { label: t('fundraising.grant.step.close'), icon: 'i-lucide-archive', onSelect: () => { stepping.value = 'close' } },
    ])
  }
  if (g.value.state !== 'awarded') groups.push([{ label: t('fundraising.grant.step.withdraw'), icon: 'i-lucide-circle-x', color: 'error', onSelect: () => { stepping.value = 'withdraw' } }])
  return groups
})
const summary = computed(() => g.value
  ? [
      { label: t('fundraising.grant.funder'), value: g.value.funderName },
      { label: t('fundraising.grant.fund'), value: g.value.fundName },
      ...(g.value.askedMinor !== null ? [{ label: t('fundraising.grant.asked-label'), value: money(g.value.askedMinor, g.value.currency) }] : []),
      ...(g.value.awardedMinor !== null ? [{ label: t('fundraising.grant.awarded-label'), value: money(g.value.awardedMinor, g.value.currency) }, { label: t('fundraising.grant.received'), value: money(g.value.receivedMinor, g.value.currency) }] : []),
      ...(g.value.deadlineAt && ['planned', 'drafting'].includes(g.value.state) ? [{ label: t('fundraising.grant.deadline'), value: dateTime(g.value.deadlineAt) }] : []),
    ]
  : [])
const facts = computed(() => g.value
  ? [
      { label: t('fundraising.grant.lead'), value: g.value.leadName ?? t('fundraising.grant.none') },
      { label: t('fundraising.grant.contact-name'), value: g.value.contactName ?? t('fundraising.grant.none') },
      { label: t('fundraising.grant.contact-email'), value: g.value.contactEmail ?? t('fundraising.grant.none'), to: g.value.contactEmail ? `mailto:${g.value.contactEmail}` : undefined },
      { label: t('fundraising.grant.production'), value: g.value.productionTitle ?? t('fundraising.grant.none'), to: g.value.productionId ? `/console/programme/productions/${g.value.productionId}` : undefined },
      ...(g.value.submittedOn ? [{ label: t('fundraising.grant.submitted-on'), value: day(g.value.submittedOn) }] : []),
      ...(g.value.decidedOn ? [{ label: t('fundraising.grant.decided-on'), value: day(g.value.decidedOn) }] : []),
    ]
  : [])
// Reports and payments only begin with an award; before it, the application's details and files come first.
const tabs = computed(() => ['awarded', 'closed'].includes(g.value?.state ?? '')
  ? [{ id: 'reports', label: t('fundraising.grant.reports') }, { id: 'payments', label: t('fundraising.grant.payments') }, { id: 'files', label: t('fundraising.grant-files.label') }, { id: 'details', label: t('fundraising.grant.details') }]
  : [{ id: 'details', label: t('fundraising.grant.details') }, { id: 'files', label: t('fundraising.grant-files.label') }])
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <PageRecord
      v-if="g"
      :title="g.title"
      :status="text.state(g)"
      :primary="primary"
      :actions="actions"
      :summary="summary"
      record-type="fundraising.grant"
      :record-id="g.id"
      :tabs="tabs"
      :trail="[{ label: t('fundraising.navigation.grants.label'), to: '/console/fundraising/grants' }]"
      @primary="primary?.run()"
    >
      <template
        v-if="refusal"
        #notice
      >
        <RefusalNotice :refusal="refusal" />
      </template>
      <template #tab-reports>
        <FundraisingGrantReports
          :grant="g"
          :reports="data?.reports ?? []"
          :can-manage="!!data?.canManage"
          @changed="refresh()"
        />
      </template>
      <template #tab-payments>
        <FundraisingPaymentList
          :payments="data?.payments ?? []"
          :empty-help="t('fundraising.grant.payments-empty-help')"
        />
      </template>
      <template #tab-files>
        <FundraisingGrantFiles
          :grant-id="g.id"
          :files="data?.files ?? []"
          :can-manage="!!data?.canManage"
          @changed="refresh()"
        />
      </template>
      <template #tab-details>
        <div class="space-y-6">
          <FactStrip :facts="facts" />
          <UAlert
            v-if="g.conditions"
            variant="subtle"
            icon="i-lucide-scroll-text"
            :title="t('fundraising.grant.conditions')"
            :description="g.conditions"
          />
          <UAlert
            v-if="g.reason"
            variant="subtle"
            icon="i-lucide-message-square"
            :title="t(g.state === 'withdrawn' ? 'fundraising.grant.withdraw-reason' : 'fundraising.grant.close-reason')"
            :description="g.funderTold ? `${g.reason} ${t('fundraising.grant.funder-was-told')}` : g.reason"
          />
        </div>
      </template>
    </PageRecord>
    <FundraisingGrantDialog
      :grant="editing"
      @close="editing = undefined"
      @saved="refresh()"
    />
    <FundraisingPaymentDialog
      v-if="g"
      v-model:open="paying"
      kind="grant"
      :record-id="g.id"
      :owed-minor="(g.awardedMinor ?? 0) - g.receivedMinor"
      :currency="g.currency"
      :accounts="data?.accounts ?? []"
      @saved="refresh()"
    />
    <FundraisingGrantStepDialog
      v-if="g"
      :grant="g"
      :step="stepping"
      @close="stepping = null"
      @saved="refresh()"
    />
  </DataBoundary>
</template>
