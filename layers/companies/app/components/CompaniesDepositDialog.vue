<!-- Taking a hire deposit (CO-35, rule M2): the agreed amount, recorded as arriving in one of the
     theatre's accounts on a day, with its reference. Payments holds it until it goes back. -->
<script setup lang="ts">
import type { DepositView } from '../../shared/views'

const props = defineProps<{ engagementId: string, deposit: DepositView }>()
const open = defineModel<boolean>('open', { default: false })
const emit = defineEmits<{ taken: [] }>()
const { t } = useT()
const { money } = useMoneyText()
const { $api } = useNuxtApp()
const form = reactive({ providerAccountId: undefined as string | undefined, receivedOn: '', reference: '' })
const formEl = useFormRef('formEl')
const accountItems = computed(() => props.deposit.accounts.map(a => ({ value: a.id, label: a.label })))
const { refusal, attempt, today } = useRecordDialog(open, formEl, () => {
  Object.assign(form, { providerAccountId: props.deposit.accounts.length === 1 ? props.deposit.accounts[0]!.id : undefined, receivedOn: today(), reference: '' })
})

async function save() {
  const body = { amountMinor: props.deposit.amountMinor, ...form, reference: form.reference.trim() }
  if (await attempt(key => $api(`/api/companies/engagements/${props.engagementId}/deposit` as string, { method: 'POST', headers: { 'idempotency-key': key }, body }))) emit('taken')
}
</script>

<template>
  <UModal
    v-model:open="open"
    :title="t('companies.deposit.take')"
    :description="t('companies.deposit.take-help', { amount: money(deposit.amountMinor, deposit.currency) })"
  >
    <template #body>
      <EmptyState
        v-if="!deposit.accounts.length"
        icon="i-lucide-landmark"
        :title="t('companies.deposit.no-accounts')"
        :description="t('companies.deposit.no-accounts-help')"
      />
      <UForm
        v-else
        id="company-deposit"
        ref="formEl"
        :state="form"
        :validate="() => needs({ providerAccountId: form.providerAccountId, receivedOn: form.receivedOn, reference: form.reference })"
        class="space-y-4"
        novalidate
        @submit="save"
      >
        <RefusalNotice :refusal="refusal" />
        <FieldGroup :title="t('companies.deposit.where')">
          <UFormField
            name="providerAccountId"
            :label="t('companies.deposit.account')"
            required
          >
            <USelect
              v-model="form.providerAccountId"
              :items="accountItems"
            />
          </UFormField>
          <UFormField
            name="receivedOn"
            :label="t('companies.deposit.received-on')"
            required
          >
            <FieldDate
              v-model="form.receivedOn"
              :max="today()"
            />
          </UFormField>
        </FieldGroup>
        <UFormField
          name="reference"
          :label="t('companies.settlements.reference')"
          :help="t('companies.settlements.reference-help')"
          required
        >
          <UInput
            v-model="form.reference"
            maxlength="80"
          />
        </UFormField>
      </UForm>
    </template>
    <template
      v-if="deposit.accounts.length"
      #footer
    >
      <UButton
        type="submit"
        form="company-deposit"
        :label="t('companies.deposit.take-button')"
      />
    </template>
  </UModal>
</template>
