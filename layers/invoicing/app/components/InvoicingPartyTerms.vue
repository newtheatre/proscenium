<!-- A party's standing terms (IE-29): days to pay, a reference printed on every invoice, reminders, the
     expense account and VAT rate a new line starts on, and for a person the address invoices print. -->
<script setup lang="ts">
const props = defineProps<{ module: 'companies' | 'core', partyId: string }>()
const { t } = useT()
const toast = useToast()
const { toRefusal, fieldErrors } = useRefusal()
const { data, status, error, refresh, form, save } = await usePartyTerms(props.module, () => props.partyId)
const formEl = useFormRef('formEl')
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
const taxItems = computed(() => [
  { value: null, label: t('invoicing.screens.party.tax-default') },
  ...(data.value?.taxCodes ?? []).map(c => ({ value: c.code, label: c.label })),
])
const accountItems = computed(() => [
  { value: null, label: t('invoicing.screens.party.account-none') },
  ...(data.value?.expenseAccounts ?? []).map(a => ({ value: a.id, label: a.code ? `${a.code} ${a.name}` : a.name })),
])

async function submit() {
  refusal.value = null
  try {
    await save()
    toast.add({ title: t('invoicing.screens.party.saved'), color: 'success' })
  }
  catch (e) {
    refusal.value = toRefusal(e)
    formEl.value?.setErrors(fieldErrors(refusal.value))
  }
}
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <UForm
      v-if="data"
      ref="formEl"
      :state="form"
      :disabled="!data.canChange"
      class="max-w-xl space-y-4"
      novalidate
      @submit="submit"
    >
      <RefusalNotice :refusal="refusal" />
      <UFormField
        name="termsDays"
        :label="t('invoicing.screens.party.terms')"
        :help="t('invoicing.screens.party.terms-help', { days: data.theatreTermsDays })"
      >
        <FieldNumber
          v-model="form.termsDays"
          :min="0"
          :max="120"
          :placeholder="String(data.theatreTermsDays)"
        />
      </UFormField>
      <UFormField
        name="standingReference"
        :label="t('invoicing.screens.party.reference')"
        :help="t('invoicing.screens.party.reference-help')"
      >
        <UInput
          v-model="form.standingReference"
          :maxlength="60"
        />
      </UFormField>
      <UFormField
        name="defaultAccountId"
        :label="t('invoicing.screens.party.account')"
        :help="t('invoicing.screens.party.account-help')"
      >
        <USelectMenu
          v-model="form.defaultAccountId"
          :items="accountItems"
          value-key="value"
        />
      </UFormField>
      <UFormField
        v-if="data.taxCodes.length"
        name="defaultTaxCode"
        :label="t('invoicing.screens.party.tax')"
        :help="t('invoicing.screens.party.tax-help')"
      >
        <USelect
          v-model="form.defaultTaxCode"
          :items="taxItems"
        />
      </UFormField>
      <UFormField name="sendReminders">
        <UCheckbox
          v-model="form.sendReminders"
          :label="t('invoicing.screens.party.reminders')"
          :description="t('invoicing.screens.party.reminders-help')"
        />
      </UFormField>
      <UFormField
        v-if="data.person"
        name="address"
        :label="t('invoicing.screens.party.address')"
        :help="t('invoicing.screens.party.address-help')"
      >
        <UTextarea
          v-model="form.address"
          :maxlength="400"
          :rows="3"
        />
      </UFormField>
      <UFormField
        name="note"
        :label="t('invoicing.screens.party.note')"
        :help="t('invoicing.screens.party.note-help')"
      >
        <UTextarea
          v-model="form.note"
          :maxlength="500"
          :rows="2"
        />
      </UFormField>
      <UButton
        v-if="data.canChange"
        type="submit"
        :label="t('invoicing.screens.party.save')"
      />
    </UForm>
  </DataBoundary>
</template>
