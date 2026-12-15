<!-- Setting a production loan's hire fee (CO-44). The company is charged it on the settlement
     of its engagement for that production, as the fee stands when the settlement is worked out. -->
<script setup lang="ts">
const props = defineProps<{ loanId: string, hireFeeMinor: number, currency: string }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ saved: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const form = reactive({ hireFeeMinor: null as number | null })
const formEl = useFormRef('formEl')
const { refusal, attempt } = useRecordDialog(open, formEl, () => {
  form.hireFeeMinor = props.hireFeeMinor || null
})

async function save() {
  const body = { hireFeeMinor: form.hireFeeMinor ?? 0 }
  if (await attempt(key => $api(`/api/inventory/loans/${encodeURIComponent(props.loanId)}/hire-fee` as string, { method: 'POST', headers: { 'idempotency-key': key }, body }))) emit('saved')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('inventory.loan.hire-fee')"
    :description="t('inventory.loan.hire-fee-help')"
  >
    <template #body>
      <UForm
        id="inventory-hire-fee"
        ref="formEl"
        :state="form"
        :validate="() => []"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="hireFeeMinor"
          :label="t('inventory.loan.hire-fee')"
        >
          <FieldMoney
            v-model="form.hireFeeMinor"
            :currency="currency"
            :min="0"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="inventory-hire-fee"
        :loading="formEl?.loading"
        :label="t('inventory.loan.hire-fee-save')"
      />
    </template>
  </UModal>
</template>
