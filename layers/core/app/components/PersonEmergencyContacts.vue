<!-- A person's emergency contacts in the console (ID-17): closed until asked for, and read only with a
     reason, which is recorded and shown to the person. -->
<script setup lang="ts">
import type { RefusalView } from '../utils/refusal'

interface Contact { name: string, relationship: string | null, phone: string }
const props = defineProps<{ accountId: string, title: string }>()

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const READ_REASONS = ['emergency', 'incident', 'welfare-follow-up', 'activity-check'] as const
const askingWhy = ref(false)
const why = ref<typeof READ_REASONS[number]>('emergency')
const contacts = ref<Contact[] | null>(null)
const refusal = ref<RefusalView | null>(null)

async function readContacts() {
  refusal.value = null
  try {
    const path: string = `/api/core/accounts/${encodeURIComponent(props.accountId)}/emergency-contacts`
    contacts.value = (await $api<{ contacts: Contact[] }>(path, { query: { reason: why.value } })).contacts
    askingWhy.value = false
  }
  catch (e) {
    refusal.value = toRefusal(e)
    askingWhy.value = false
  }
}
</script>

<template>
  <PageSection
    :title="t('core.person.contacts.title')"
    :description="t('core.person.contacts.description')"
  >
    <RefusalNotice :refusal="refusal" />
    <UButton
      v-if="!contacts"
      color="neutral"
      variant="outline"
      icon="i-lucide-phone"
      :label="t('core.person.contacts.read')"
      @click="askingWhy = true"
    />
    <p
      v-else-if="!contacts.length"
      class="text-sm text-muted"
    >
      {{ t('core.person.contacts.none') }}
    </p>
    <RecordList
      v-else
      :label="t('core.person.contacts.title')"
      flush
    >
      <RecordListItem
        v-for="(c, n) in contacts"
        :key="n"
        :name="c.relationship ? t('core.person.contacts.who', { name: c.name, relationship: c.relationship }) : c.name"
        :description="c.phone"
      />
    </RecordList>

    <UModal
      v-model:open="askingWhy"
      :title="t('core.person.contacts.why-title', { name: title })"
      :description="t('core.person.contacts.why-description')"
    >
      <template #body>
        <UFormField :label="t('core.person.contacts.why')">
          <URadioGroup
            v-model="why"
            :items="READ_REASONS.map(r => ({ value: r, label: t(`core.person.contacts.reasons.${r}`) }))"
          />
        </UFormField>
      </template>
      <template #footer>
        <UButton
          loading-auto
          :label="t('core.person.contacts.read')"
          @click="readContacts"
        />
      </template>
    </UModal>
  </PageSection>
</template>
