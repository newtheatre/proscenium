<!-- Who an invoice or bill is with (IE-29): a name typed here, a person with an account, or, while
     Companies is on, a company it keeps, each with its own picker; then the name it is made out to. -->
<script setup lang="ts">
import type { PartyKind } from '../utils/invoicingParty'

const props = defineProps<{ label: string, companies: boolean, nameLabel: string, nameHelp: string }>()
const kind = defineModel<PartyKind>('kind', { required: true })
const accountId = defineModel<string | undefined>('accountId')
const companyId = defineModel<string | undefined>('companyId')
const name = defineModel<string>('name', { required: true })
const { t } = useT()

const items = computed(() => [
  { value: 'one-off', label: t('invoicing.screens.draft.party-one-off') },
  { value: 'account', label: t('invoicing.screens.draft.party-account') },
  ...(props.companies || kind.value === 'company' ? [{ value: 'company', label: t('invoicing.screens.draft.party-company') }] : []),
])
const company = computed({ get: () => companyId.value ?? null, set: (v: string | null) => { companyId.value = v ?? undefined } })
</script>

<template>
  <UFormField
    name="partyKind"
    :label="label"
  >
    <URadioGroup
      v-model="kind"
      :items="items"
      orientation="horizontal"
    />
  </UFormField>
  <UFormField
    v-if="kind === 'account'"
    name="accountId"
    :label="t('invoicing.screens.draft.person')"
    required
  >
    <PersonPicker v-model="accountId" />
  </UFormField>
  <UFormField
    v-if="kind === 'company'"
    name="companyId"
    :label="t('invoicing.screens.draft.company')"
    required
  >
    <FieldRecord
      v-model="company"
      record="companies.company"
    />
  </UFormField>
  <UFormField
    name="billToName"
    :label="nameLabel"
    :help="kind === 'one-off' ? undefined : nameHelp"
    :required="kind === 'one-off'"
  >
    <UInput
      v-model="name"
      maxlength="120"
    />
  </UFormField>
</template>
