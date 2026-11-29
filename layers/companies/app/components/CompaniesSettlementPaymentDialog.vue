<!-- Recording money paid against an approved settlement while Invoices is off (CO-34, rule M4). The
     screen sends what it showed as outstanding, so a payment recorded meanwhile refuses (M5). -->
<script setup lang="ts">
import type { SettlementVersion } from '../../shared/views'

const props = defineProps<{ version: SettlementVersion }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ recorded: [paid: boolean] }>()
const { t } = useT()
const { money } = useMoneyText()
const { $api } = useNuxtApp()
const { toRefusal, fieldErrors } = useRefusal()
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const form = reactive({ amountMinor: null as number | null, method: 'bank-transfer' as 'bank-transfer' | 'cheque', reference: '' })
const formRef = useTemplateRef<{ setErrors: (errors: { name: string, message: string }[]) => void }>('formEl')
const methods = computed(() => (['bank-transfer', 'cheque'] as const).map(value => ({ value, label: t(`companies.settlements.methods.${value}`) })))

watch(open, (now) => {
  if (!now) return
  refusal.value = null
  Object.assign(form, { amountMinor: props.version.outstandingMinor, method: 'bank-transfer', reference: '' })
})

async function submit() {
  refusal.value = null
  try {
    const done = await $api<{ paid: boolean }>(`/api/companies/settlements/${props.version.id}/payments` as string, {
      method: 'POST',
      body: { amountMinor: form.amountMinor, method: form.method, reference: form.reference || undefined, outstandingMinor: props.version.outstandingMinor },
    })
    emit('recorded', done.paid)
    open.value = false
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formRef.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t(version.balanceMinor > 0 ? 'companies.settlements.record-out' : 'companies.settlements.record-in')"
    :description="t('companies.settlements.outstanding', { amount: money(version.outstandingMinor, version.currency) })"
  >
    <template #body>
      <UForm
        id="company-settlement-payment"
        ref="formEl"
        :state="form"
        :validate="() => needs({ amountMinor: form.amountMinor })"
        class="space-y-4"
        novalidate
        @submit="submit"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="amountMinor"
          :label="t('companies.settlements.amount')"
          required
        >
          <FieldMoney
            v-model="form.amountMinor"
            :currency="version.currency"
            :min="1"
            :max="version.outstandingMinor"
          />
        </UFormField>
        <UFormField
          name="method"
          :label="t('companies.settlements.method')"
        >
          <USelect
            v-model="form.method"
            :items="methods"
          />
        </UFormField>
        <UFormField
          name="reference"
          :label="t('companies.settlements.reference')"
          :help="t('companies.settlements.reference-help')"
        >
          <UInput
            v-model="form.reference"
            maxlength="80"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="company-settlement-payment"
        :label="t('companies.settlements.record-button')"
      />
    </template>
  </UModal>
</template>
