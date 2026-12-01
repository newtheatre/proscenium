<!-- Hand back a recorded gift (FR-18): money that came by cheque or transfer goes back the same way,
     and this records how much, how, when and the bank's reference. -->
<script setup lang="ts">
const props = defineProps<{ donationId: string, leftMinor: number, currency: string }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ recorded: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { money } = useMoneyText()
const toast = useToast()
const formEl = useFormRef('formEl')
const methods = ['bank-transfer', 'cheque'] as const
const methodItems = computed(() => methods.map(m => ({ value: m, label: t(`fundraising.hand-back.methods.${m}`) })))
const form = reactive({ amountMinor: null as number | null, method: 'bank-transfer' as typeof methods[number], paidOn: '', reference: '' })
const { refusal, attempt, today } = useRecordDialog(open, formEl, () => {
  Object.assign(form, { amountMinor: props.leftMinor, method: 'bank-transfer', paidOn: today(), reference: '' })
})
function validate() {
  if (form.amountMinor && form.amountMinor > props.leftMinor) return [{ name: 'amountMinor', message: t('fundraising.refund.too-much') }]
  return needs({ amountMinor: form.amountMinor, paidOn: form.paidOn })
}
async function save() {
  const done = await attempt(key => $api(`/api/fundraising/donations/${props.donationId}/hand-back` as string, {
    method: 'POST',
    headers: { 'idempotency-key': key },
    body: { amountMinor: form.amountMinor, method: form.method, paidOn: form.paidOn, reference: form.reference.trim() || undefined },
  }))
  if (!done) return
  toast.add({ title: t('fundraising.hand-back.recorded'), color: 'success' })
  emit('recorded')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('fundraising.hand-back.title')"
    :description="t('fundraising.hand-back.help', { left: money(leftMinor, currency) })"
  >
    <template #body>
      <UForm
        id="fundraising-hand-back"
        ref="formEl"
        :state="form"
        :validate="validate"
        novalidate
        class="space-y-4"
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="amountMinor"
          :label="t('fundraising.hand-back.amount')"
          required
        >
          <FieldMoney
            v-model="form.amountMinor"
            :currency="currency"
            :min="1"
            :max="leftMinor"
          />
        </UFormField>
        <UFormField
          name="method"
          :label="t('fundraising.hand-back.method')"
          required
        >
          <USelect
            v-model="form.method"
            :items="methodItems"
          />
        </UFormField>
        <UFormField
          name="paidOn"
          :label="t('fundraising.hand-back.paid-on')"
          required
        >
          <FieldDate
            v-model="form.paidOn"
            :max="today()"
          />
        </UFormField>
        <UFormField
          name="reference"
          :label="t('fundraising.hand-back.reference')"
          :help="t('fundraising.hand-back.reference-help')"
        >
          <UInput
            v-model="form.reference"
            maxlength="40"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="fundraising-hand-back"
        :loading="formEl?.loading"
        :label="t('fundraising.hand-back.save')"
      />
    </template>
  </UModal>
</template>
