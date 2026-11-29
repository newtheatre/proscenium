<!-- Record HMRC's payment of a claim (FR-27, M3): how much arrived, when, in which account and its bank
     reference. A different amount from the claim needs the reason HMRC gave. -->
<script setup lang="ts">
const props = defineProps<{ claimId: string, claimedMinor: number, currency: string, accounts: { id: string, label: string }[] }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ done: [] }>()
const { t } = useT()
const { toLocal } = useDates()
const formEl = useFormRef('formEl')
const { refusal, fresh, post } = useDeclarationPost(formEl)
const today = () => toLocal(Date.now()).slice(0, 10) // not-policy: the date part of a local date and time
const blank = () => ({ paidMinor: props.claimedMinor as number | null, paidOn: today(), providerAccountId: props.accounts.length === 1 ? props.accounts[0]!.id : undefined as string | undefined, reference: '', reason: '' })
const form = reactive(blank())
const differs = computed(() => form.paidMinor !== null && form.paidMinor !== props.claimedMinor)
const accountItems = computed(() => props.accounts.map(a => ({ value: a.id, label: a.label })))
watch(open, (now) => {
  if (!now) return
  Object.assign(form, blank())
  fresh()
})

const validate = () => needs({ paidMinor: form.paidMinor, paidOn: form.paidOn, providerAccountId: form.providerAccountId, reference: form.reference.trim(), ...(differs.value ? { reason: form.reason.trim() } : {}) })

async function save() {
  const body = { paidMinor: form.paidMinor, paidOn: form.paidOn, providerAccountId: form.providerAccountId, reference: form.reference.trim(), reason: differs.value ? form.reason.trim() : undefined }
  if (!await post(`/api/fundraising/claims/${props.claimId}/paid`, body, t('fundraising.claim.paid'))) return
  open.value = false
  emit('done')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('fundraising.claim.record-payment')"
    :description="t('fundraising.claim.record-payment-help')"
  >
    <template #body>
      <UForm
        id="fundraising-claim-paid"
        ref="formEl"
        :state="form"
        :validate="validate"
        novalidate
        class="space-y-4"
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <UFormField
          name="paidMinor"
          :label="t('fundraising.claim.paid-amount')"
          required
        >
          <FieldMoney
            v-model="form.paidMinor"
            :currency="currency"
            :min="1"
          />
        </UFormField>
        <UFormField
          v-if="differs"
          name="reason"
          :label="t('fundraising.claim.difference-reason')"
          :help="t('fundraising.claim.difference-reason-help')"
          required
        >
          <UTextarea
            v-model="form.reason"
            :rows="2"
            maxlength="500"
          />
        </UFormField>
        <UFormField
          name="paidOn"
          :label="t('fundraising.claim.paid-on')"
          required
        >
          <FieldDate
            v-model="form.paidOn"
            :max="today()"
          />
        </UFormField>
        <UFormField
          name="providerAccountId"
          :label="t('fundraising.record.account')"
          required
        >
          <USelect
            v-model="form.providerAccountId"
            :items="accountItems"
          />
        </UFormField>
        <UFormField
          name="reference"
          :label="t('fundraising.claim.bank-reference')"
          required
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
        form="fundraising-claim-paid"
        :loading="formEl?.loading"
        :label="t('fundraising.claim.record-payment')"
      />
    </template>
  </UModal>
</template>
