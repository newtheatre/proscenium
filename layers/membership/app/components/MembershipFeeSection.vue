<!-- A membership's fee on its console page (P7, P9), from Membership fees: what it is and whether it
     is paid, with waiving an unpaid one and asking for a refund of a paid one. Absent with no fee. -->
<script setup lang="ts">
interface Fee { charge: { id: string, state: 'open' | 'paid' | 'void' | 'refunded' | 'part-refunded', amountMinor: number, refundedMinor: number, currency: string, paidAt: number | null } | null, canWaive: boolean, canRefund: boolean }

const props = defineProps<{ membershipId: string, name: string }>()
const emit = defineEmits<{ waived: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { dateTime } = useDates()
const { money } = useMoneyText()
const toast = useToast()
const fee = await useAPI<Fee>(() => `/api/membership-fees/memberships/${props.membershipId}/charge`, { key: `membership:fee:${props.membershipId}`, default: () => ({ charge: null, canWaive: false, canRefund: false }) })
const charge = computed(() => fee.error.value ? null : fee.data.value?.charge ?? null)
const feeLine = computed(() => {
  const c = charge.value
  if (!c) return ''
  const parts = [t(`membership.membership.fee-states.${c.state}`, { amount: money(c.amountMinor, c.currency) })]
  if (c.paidAt) parts.push(dateTime(c.paidAt))
  if (c.refundedMinor) parts.push(t('membership.membership.fee-refunded', { amount: money(c.refundedMinor, c.currency) }))
  return parts.join(' · ')
})

const waiving = ref(false)
const waiveNote = ref('')
const refunding = ref(false)
const refundMinor = ref<number | null>(null)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
function openWaive() {
  waiveNote.value = ''
  refusal.value = null
  waiving.value = true
}
function openRefund() {
  refundMinor.value = charge.value ? charge.value.amountMinor - charge.value.refundedMinor : null
  refusal.value = null
  refunding.value = true
}
async function waive() {
  refusal.value = null
  try {
    await $api(`/api/membership-fees/charges/${charge.value!.id}/waive` as string, { method: 'POST', body: { note: waiveNote.value } })
    waiving.value = false
    toast.add({ title: t('membership.membership.waived-toast'), color: 'success' })
    await fee.refresh()
    emit('waived')
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
async function refund() {
  refusal.value = null
  try {
    const asked = await $api<{ state: 'requested' | 'approved' }>(`/api/membership-fees/charges/${charge.value!.id}/refund` as string, { method: 'POST', body: { amountMinor: refundMinor.value } })
    refunding.value = false
    toast.add({ title: t(asked.state === 'approved' ? 'membership.membership.refund-approved' : 'membership.membership.refund-requested'), color: 'success' })
    await fee.refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const membershipWaiveForm = useFormRef('membershipWaiveForm')
const membershipRefundForm = useFormRef('membershipRefundForm')
</script>

<template>
  <PageSection
    v-if="charge"
    :title="t('membership.membership.fee')"
  >
    <template #actions>
      <UButton
        v-if="fee.data.value?.canWaive"
        color="neutral"
        variant="outline"
        :label="t('membership.membership.waive')"
        @click="openWaive"
      />
      <UButton
        v-if="fee.data.value?.canRefund"
        color="neutral"
        variant="outline"
        :label="t('membership.membership.refund')"
        @click="openRefund"
      />
    </template>
    <p>{{ feeLine }}</p>

    <UModal
      v-model:open="waiving"
      :title="t('membership.membership.waive-title', { name })"
    >
      <template #body>
        <UForm
          id="membership-waive"
          ref="membershipWaiveForm"
          :state="{ waiveNote }"
          :validate="() => needs({ waiveNote })"
          class="space-y-4"
          novalidate
          @submit="waive"
        >
          <RefusalNotice :refusal="refusal" />
          <p class="text-sm text-muted">
            {{ t('membership.membership.waive-consequence') }}
          </p>
          <UFormField
            name="waiveNote"
            :label="t('membership.membership.end-note')"
            :help="t('membership.membership.end-note-help')"
            required
          >
            <UTextarea
              v-model="waiveNote"
              maxlength="500"
              :rows="2"
            />
          </UFormField>
        </UForm>
      </template>
      <template #footer>
        <UButton
          type="submit"
          form="membership-waive"
          :loading="membershipWaiveForm?.loading"
          :label="t('membership.membership.waive')"
        />
      </template>
    </UModal>

    <UModal
      v-model:open="refunding"
      :title="t('membership.membership.refund-title', { name })"
    >
      <template #body>
        <UForm
          id="membership-refund"
          ref="membershipRefundForm"
          :state="{ refundMinor }"
          :validate="() => needs({ refundMinor: refundMinor || null })"
          class="space-y-4"
          novalidate
          @submit="refund"
        >
          <RefusalNotice :refusal="refusal" />
          <p class="text-sm text-muted">
            {{ t('membership.membership.refund-consequence') }}
          </p>
          <UFormField
            name="refundMinor"
            :label="t('membership.membership.refund-amount')"
            required
          >
            <FieldMoney
              v-model="refundMinor"
              :currency="charge.currency"
              :min="1"
              :max="charge.amountMinor - charge.refundedMinor"
            />
          </UFormField>
        </UForm>
      </template>
      <template #footer>
        <UButton
          type="submit"
          form="membership-refund"
          color="error"
          :loading="membershipRefundForm?.loading"
          :label="t('membership.membership.refund')"
        />
      </template>
    </UModal>
  </PageSection>
</template>
