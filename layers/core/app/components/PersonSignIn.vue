<!-- How a person signs in, on their page in the console: their passkeys, with when each was last used,
     and the providers they sign in with; or that they sign in by email alone. -->
<script setup lang="ts">
export interface Passkey { id: string, label: string, addedAt: number, lastUsedAt: number | null }

defineProps<{ passkeys: Passkey[], providers: string[] }>()
const { t } = useT()
const { day, dateTime } = useDates()
</script>

<template>
  <PageSection :title="t('core.person.sign-in.title')">
    <p
      v-if="!passkeys.length && !providers.length"
      class="text-sm text-muted"
    >
      {{ t('core.person.sign-in.email-only') }}
    </p>
    <RecordList
      v-if="passkeys.length"
      :label="t('core.person.sign-in.passkeys')"
      flush
    >
      <RecordListItem
        v-for="k in passkeys"
        :key="k.id"
        :name="k.label"
        :description="k.lastUsedAt ? t('core.person.sign-in.last-used', { when: dateTime(k.lastUsedAt) }) : t('core.person.sign-in.added', { day: day(k.addedAt) })"
      />
    </RecordList>
    <p
      v-for="provider in providers"
      :key="provider"
      class="text-sm"
    >
      {{ t('core.person.sign-in.provider', { provider: provider === 'google' ? 'Google' : provider }) }}
    </p>
  </PageSection>
</template>
