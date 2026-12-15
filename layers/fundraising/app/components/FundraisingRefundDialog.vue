<!-- Refund a gift (FR-18, D6): some or all of what is left, back the way it was paid. Payments' own
     rule decides whether someone else must approve it first. -->
<script setup lang="ts">
const props = defineProps<{ donationId: string, leftMinor: number, currency: string }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ asked: [] }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { money } = useMoneyText()
const { toRefusal, fieldErrors } = useRefusal()
const toast = useToast()
const formEl = useFormRef('formEl')
const form = reactive({ amountMinor: null as number | null })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
watch(open, (v) => {
  if (!v) return
  form.amountMinor = props.leftMinor
  refusal.value = null
})
function validate() {
  if (!form.amountMinor) return [{ name: 'amountMinor', message: t('fundraising.refund.amount-needed') }]
  return form.amountMinor > props.leftMinor ? [{ name: 'amountMinor', message: t('fundraising.refund.too-much') }] : []
}
async function ask() {
  refusal.value = null
  try {
    const asked = await $api<{ state: 'requested' | 'approved' }>(`/api/fundraising/donations/${props.donationId}/refund` as string, { method: 'POST', body: { amountMinor: form.amountMinor } })
    toast.add({ title: t(`fundraising.refund.${asked.state}`), color: 'success' })
    emit('asked')
    open.value = false
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('fundraising.refund.title')"
    :description="t('fundraising.refund.help', { left: money(leftMinor, currency) })"
  >
    <template #body>
      <UForm
        id="fundraising-refund"
        ref="formEl"
        :state="form"
        :validate="validate"
        novalidate
        class="space-y-4"
        @submit="ask"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="amountMinor"
          :label="t('fundraising.refund.amount')"
          required
        >
          <FieldMoney
            v-model="form.amountMinor"
            :currency="currency"
            :min="1"
            :max="leftMinor"
          />
        </UFormField>
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="fundraising-refund"
        :loading="formEl?.loading"
        :label="t('fundraising.refund.ask')"
      />
    </template>
  </UModal>
</template>
