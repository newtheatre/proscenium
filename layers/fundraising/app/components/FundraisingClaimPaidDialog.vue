<!-- Record HMRC's payment of a claim (FR-27, M3): how much arrived, when, in which account and its bank
     reference. A different amount from the claim needs the reason HMRC gave. -->
<script setup lang="ts">
const props = defineProps<{ claimId: string, claimedMinor: number, currency: string, accounts: { id: string, label: string }[] }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ done: [] }>()
const { t } = useT()
const { formEl, refusal, post, form } = useClaimForm(open, day => ({ paidMinor: props.claimedMinor as number | null, paidOn: day, providerAccountId: props.accounts.length === 1 ? props.accounts[0]!.id : undefined as string | undefined, reference: '', reason: '' }))
const differs = computed(() => form.paidMinor !== null && form.paidMinor !== props.claimedMinor)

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
        <FundraisingBankFields
          v-model:on="form.paidOn"
          v-model:account-id="form.providerAccountId"
          v-model:reference="form.reference"
          :accounts="accounts"
          date-name="paidOn"
          :date-label="t('fundraising.claim.paid-on')"
        />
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
