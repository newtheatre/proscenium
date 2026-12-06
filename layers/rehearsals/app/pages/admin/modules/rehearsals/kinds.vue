<!-- Call kinds and their rooms (C1, RH-06): each kind of call books its room for a Spaces purpose, so a
     technical rehearsal can outrank a meeting. The kinds themselves are a list the theatre edits under
     Admin's lists; this page only chooses the purpose each uses. -->
<script setup lang="ts">
import type { Kind } from '../../../../../server/kinds'

const { t } = useT()
const { $api } = useNuxtApp()
const toast = useToast()
const { toRefusal } = useRefusal()
const { data, status, error, refresh } = await useAPI<{ kinds: Kind[], purposes: { slug: string, name: string }[] }>('/api/rehearsals/kinds', { key: 'rehearsals:kinds' })
const items = computed(() => (data.value?.purposes ?? []).map(p => ({ value: p.slug, label: p.name })))
const live = computed(() => (data.value?.kinds ?? []).filter(k => !k.retired))
const retired = computed(() => (data.value?.kinds ?? []).filter(k => k.retired))

async function choose(kind: Kind, purposeSlug: string) {
  try {
    await $api(`/api/rehearsals/kinds/${kind.id}`, { method: 'PUT', body: { purposeSlug } })
    toast.add({ title: t('rehearsals.kinds.saved', { kind: kind.label }), color: 'success' })
  }
  catch (e) {
    const r = toRefusal(e)
    toast.add({ title: r.reason, description: r.remedy, color: 'error' })
  }
  await refresh()
}
</script>

<template>
  <PageFrame
    :title="t('rehearsals.navigation.kinds.label')"
    :description="t('rehearsals.kinds.help')"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div class="space-y-4">
        <EmptyState
          v-if="!live.length"
          icon="i-lucide-clapperboard"
          :title="t('rehearsals.kinds.none')"
          :description="t('rehearsals.kinds.none-help')"
        />
        <RecordList
          v-else
          :label="t('rehearsals.navigation.kinds.label')"
        >
          <RecordListItem
            v-for="k in live"
            :key="k.id"
            icon="i-lucide-clapperboard"
            :name="k.label"
          >
            <USelect
              :model-value="k.purposeSlug"
              :items="items"
              :aria-label="t('rehearsals.kinds.purpose', { kind: k.label })"
              class="w-48"
              @update:model-value="choose(k, String($event))"
            />
          </RecordListItem>
        </RecordList>
        <CollapsibleDivider
          :label="t('rehearsals.kinds.retired')"
          :count="retired.length"
        >
          <RecordList :label="t('rehearsals.kinds.retired')">
            <RecordListItem
              v-for="k in retired"
              :key="k.id"
              icon="i-lucide-clapperboard"
              :name="k.label"
              :description="items.find(i => i.value === k.purposeSlug)?.label"
              muted
            />
          </RecordList>
        </CollapsibleDivider>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
