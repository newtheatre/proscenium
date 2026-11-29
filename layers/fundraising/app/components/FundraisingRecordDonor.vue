<!-- Who gave a recorded gift (C4): a person with an account, found with the person picker by those who
     may search, or a name or an organisation typed in, with an address for the thanks. -->
<script setup lang="ts">
defineProps<{ canSearch: boolean }>()
const by = defineModel<'account' | 'typed'>('by', { required: true })
const accountId = defineModel<string | undefined>('accountId', { required: true })
const name = defineModel<string>('name', { required: true })
const organisation = defineModel<string>('organisation', { required: true })
const email = defineModel<string>('email', { required: true })
const { t } = useT()
const byItems = computed(() => (['account', 'typed'] as const).map(value => ({ value, label: t(`fundraising.record.by.${value}`) })))
</script>

<template>
  <FieldGroup :title="t('fundraising.record.donor')">
    <UFormField
      v-if="canSearch"
      name="by"
    >
      <URadioGroup
        v-model="by"
        :items="byItems"
        orientation="horizontal"
      />
    </UFormField>
    <UFormField
      v-if="canSearch && by === 'account'"
      name="accountId"
      :label="t('fundraising.record.person')"
      required
    >
      <PersonPicker v-model="accountId" />
    </UFormField>
    <template v-else>
      <UFormField
        name="name"
        :label="t('fundraising.record.name')"
        :help="t('fundraising.record.name-help')"
      >
        <UInput
          v-model="name"
          maxlength="120"
        />
      </UFormField>
      <UFormField
        name="organisation"
        :label="t('fundraising.record.organisation')"
      >
        <UInput
          v-model="organisation"
          maxlength="120"
        />
      </UFormField>
      <UFormField
        name="email"
        :label="t('fundraising.record.email')"
        :help="t('fundraising.record.email-help')"
      >
        <UInput
          v-model="email"
          type="email"
          maxlength="254"
        />
      </UFormField>
    </template>
  </FieldGroup>
</template>
