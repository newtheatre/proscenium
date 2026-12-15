<!-- Record money that arrived in the bank against a grant (FR-50, GR5) or a sponsorship (FR-32): how much,
     when, which account and its reference. More than an award asks for confirmation and the reason. -->
<script setup lang="ts">
const props = defineProps<{ kind: 'grant' | 'sponsorship', recordId: string, owedMinor: number, currency: string, accounts: { id: string, label: string }[] }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ saved: [] }>()
const { t, $api, toRefusal, fieldErrors, toast, formEl, today } = useFundraisingForm()
const { money } = useMoneyText()
const form = reactive({ receivedMinor: null as number | null, receivedOn: '', providerAccountId: undefined as string | undefined, reference: '', reason: '' })
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const owed = computed(() => Math.max(props.owedMinor, 0))
const over = computed(() => props.kind === 'grant' && form.receivedMinor !== null && form.receivedMinor > owed.value)
let idempotency = ''
watch(open, (now) => {
  if (!now) return
  Object.assign(form, { receivedMinor: owed.value || null, receivedOn: today(), providerAccountId: props.accounts.length === 1 ? props.accounts[0]!.id : undefined, reference: '', reason: '' })
  refusal.value = null
  idempotency = crypto.randomUUID()
})
const validate = () => needs({ receivedMinor: form.receivedMinor, receivedOn: form.receivedOn, providerAccountId: form.providerAccountId, reference: form.reference.trim(), ...(over.value ? { reason: form.reason.trim() } : {}) })

async function save() {
  refusal.value = null
  try {
    const base = { receivedMinor: form.receivedMinor, receivedOn: form.receivedOn, providerAccountId: form.providerAccountId, reference: form.reference.trim() }
    await $api(`/api/fundraising/${props.kind}s/${props.recordId}/payments` as string, {
      method: 'POST',
      headers: { 'idempotency-key': idempotency },
      body: props.kind === 'grant' ? { ...base, reason: form.reason.trim() || null, confirm: over.value } : base,
    })
    toast.add({ title: t('fundraising.grant.payment-recorded'), color: 'success' })
    open.value = false
    emit('saved')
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
    :title="t('fundraising.grant.record-payment')"
    :description="t(`fundraising.${kind}.record-payment-help`, { owed: money(owed, currency) })"
  >
    <template #body>
      <UForm
        id="fundraising-payment"
        ref="formEl"
        :state="form"
        :validate="validate"
        novalidate
        class="space-y-4"
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="receivedMinor"
          :label="t('fundraising.grant.payment-amount')"
          required
        >
          <FieldMoney
            v-model="form.receivedMinor"
            :currency="currency"
            :min="1"
          />
        </UFormField>
        <UFormField
          v-if="over"
          name="reason"
          :label="t('fundraising.grant.over-reason-label')"
          :help="t('fundraising.grant.over-reason-help')"
          required
        >
          <UTextarea
            v-model="form.reason"
            :rows="2"
            maxlength="500"
          />
        </UFormField>
        <FundraisingBankFields
          v-model:on="form.receivedOn"
          v-model:account-id="form.providerAccountId"
          v-model:reference="form.reference"
          :accounts="accounts"
          date-name="receivedOn"
          :date-label="t('fundraising.grant.payment-on')"
        />
      </UForm>
    </template>
    <template #footer>
      <UButton
        type="submit"
        form="fundraising-payment"
        :loading="formEl?.loading"
        :label="t('fundraising.grant.record-payment')"
      />
    </template>
  </UModal>
</template>
