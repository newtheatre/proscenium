<!-- Money that arrived in the bank (M4): the day it arrived, the account it was paid into and its bank
     reference. Shared by HMRC's payment of a claim and a funder's payment of a grant. -->
<script setup lang="ts">
const props = defineProps<{ accounts: { id: string, label: string }[], dateName: string, dateLabel: string }>()
const on = defineModel<string>('on', { required: true })
const accountId = defineModel<string | undefined>('accountId', { required: true })
const reference = defineModel<string>('reference', { required: true })
const { t } = useT()
const { toLocal } = useDates()
const today = () => toLocal(Date.now()).slice(0, 10) // not-policy: the date part of a local date and time
const accountItems = computed(() => props.accounts.map(a => ({ value: a.id, label: a.label })))
</script>

<template>
  <UFormField
    :name="dateName"
    :label="dateLabel"
    required
  >
    <FieldDate
      v-model="on"
      :max="today()"
    />
  </UFormField>
  <UFormField
    name="providerAccountId"
    :label="t('fundraising.record.account')"
    required
  >
    <USelect
      v-model="accountId"
      :items="accountItems"
    />
  </UFormField>
  <UFormField
    name="reference"
    :label="t('fundraising.claim.bank-reference')"
    required
  >
    <UInput
      v-model="reference"
      maxlength="80"
    />
  </UFormField>
</template>
