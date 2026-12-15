<!-- Documents (screens, register): every document the person may see, most urgent first (lapsed,
     review due, drafts, then current), narrowed by kind or a title. Retired ones sit below a divider. -->
<script setup lang="ts">
import type { DocumentWithPermissions } from '../../../../composables/useDocumentActions'
import type { DocumentRow } from '../../../../../server/register/documents'

definePageMeta({ layout: 'console' })

interface Kind { id: string, label: string, attachesTo: string | null, mayBePublic: boolean }

const { t } = useT()
const { data, status, error, refresh } = await useAPI<{ documents: DocumentWithPermissions[], kinds: Kind[], mayCreate: boolean }>('/api/governance/documents', { key: 'governance:documents' })
const kinds = () => data.value?.kinds ?? []
const labels = useDocumentLabels(kinds)
const kind = useListFilterInAddress('kind', 'all')
const q = useListFilterInAddress('q', '')
const searching = ref(!!q.value)
const creating = ref(false)
const uploading = ref<DocumentRow | null>(null)
const uploadOpen = computed({ get: () => !!uploading.value, set: (v) => { if (!v) uploading.value = null } })
const actions = useDocumentActions(refresh, (doc) => { uploading.value = doc })
const kindItems = computed(() => [{ value: 'all', label: t('governance.documents.all-kinds') }, ...kinds().map(k => ({ value: k.id, label: t(k.label) }))])
// The name carries the choice shown, so a speech-input user can say what they see (label-content-name-mismatch).
const kindName = computed(() => `${t('governance.documents.filter-kind')}: ${kindItems.value.find(i => i.value === kind.value)?.label ?? ''}`)
const shown = computed(() => {
  const words = q.value.trim().toLowerCase()
  return (data.value?.documents ?? []).filter(d => (kind.value === 'all' || d.kind === kind.value) && (!words || d.title.toLowerCase().includes(words)))
})
const live = computed(() => shown.value.filter(d => d.state !== 'retired'))
const retired = computed(() => shown.value.filter(d => d.state === 'retired'))
const narrowed = computed(() => !!q.value.trim() || kind.value !== 'all')
const to = (d: DocumentRow) => `/console/governance/documents/${encodeURIComponent(d.id)}`
</script>

<template>
  <PageFrame :title="t('governance.navigation.documents.label')">
    <template #primary>
      <SearchToggle
        v-model="q"
        v-model:open="searching"
        :label="t('governance.documents.search')"
      />
      <UButton
        v-if="data?.mayCreate"
        icon="i-lucide-plus"
        :label="t('governance.documents.new')"
        @click="creating = true"
      />
    </template>
    <template #toolbar>
      <USelectMenu
        v-model="kind"
        value-key="value"
        :items="kindItems"
        :aria-label="kindName"
        class="min-w-48"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <RefusalNotice :refusal="actions.refusal.value" />
      <EmptyState
        v-if="!shown.length"
        icon="i-lucide-file-text"
        :title="t(narrowed ? 'governance.documents.none-found' : 'governance.documents.none.title')"
        :description="narrowed ? undefined : t('governance.documents.none.description')"
      />
      <div
        v-else
        class="space-y-4"
      >
        <RecordList
          v-if="live.length"
          :label="t('governance.navigation.documents.label')"
        >
          <RecordListItem
            v-for="d in live"
            :key="d.id"
            :to="to(d)"
            icon="i-lucide-file-text"
            :name="d.title"
            :description="labels.line(d)"
          >
            <StatusBadge v-bind="labels.state(d)" />
            <template
              v-if="actions.items(d).length"
              #trailing
            >
              <RowActions
                :items="actions.items(d)"
                :label="t('governance.documents.actions-for', { title: d.title })"
              />
            </template>
          </RecordListItem>
        </RecordList>
        <CollapsibleDivider
          :label="t('governance.documents.retired')"
          :count="retired.length"
        >
          <RecordList :label="t('governance.documents.retired')">
            <RecordListItem
              v-for="d in retired"
              :key="d.id"
              :to="to(d)"
              icon="i-lucide-file-text"
              :name="d.title"
              :description="labels.kindName(d.kind)"
              muted
            />
          </RecordList>
        </CollapsibleDivider>
      </div>
    </DataBoundary>
    <GovernanceDocumentDialog
      v-model:open="creating"
      :kinds="data?.kinds ?? []"
      @saved="(id: string) => navigateTo(`/console/governance/documents/${encodeURIComponent(id)}`)"
    />
    <GovernanceVersionDialog
      v-model:open="uploadOpen"
      :document="uploading"
      @saved="refresh()"
    />
  </PageFrame>
</template>
