<!-- A record's Documents tab (GV-16): the documents of every kind that attaches to it, most urgent
     first, each opening its page, and "New <kind>" for each kind this person may file here. -->
<script setup lang="ts">
import type { DocumentRow } from '../../server/register/documents'

interface Kind { id: string, label: string, attachesTo: string | null }
interface RecordKind { id: string, label: string, mayCreate: boolean }

const props = defineProps<{ recordType: string, recordId: string }>()
const { t } = useT()
const { data, status, error, refresh } = await useAPI<{ documents: DocumentRow[], kinds: Kind[], recordKinds: RecordKind[] }>('/api/governance/documents', {
  query: { recordType: props.recordType, recordId: props.recordId },
  key: `governance:record-documents:${props.recordType}:${props.recordId}`,
})
const labels = useDocumentLabels(() => data.value?.kinds ?? [])
const filing = ref<string | null>(null)
const filingOpen = computed({ get: () => !!filing.value, set: (v) => { if (!v) filing.value = null } })
const record = computed(() => filing.value ? { type: props.recordType, id: props.recordId, kind: filing.value } : undefined)
const creatable = computed(() => (data.value?.recordKinds ?? []).filter(k => k.mayCreate))
const to = (d: DocumentRow) => `/console/governance/documents/${encodeURIComponent(d.id)}`
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <div class="space-y-4">
        <div
          v-if="creatable.length"
          class="flex flex-wrap gap-2"
        >
          <UButton
            v-for="k in creatable"
            :key="k.id"
            icon="i-lucide-plus"
            color="neutral"
            variant="outline"
            :label="t('governance.record-documents.new', { kind: t(k.label) })"
            @click="filing = k.id"
          />
        </div>
        <RecordList
          v-if="d.documents.length"
          :label="t('governance.record-tabs.production-documents.label')"
        >
          <RecordListItem
            v-for="doc in d.documents"
            :key="doc.id"
            :to="to(doc)"
            icon="i-lucide-file-text"
            :name="doc.title"
            :description="labels.line(doc)"
            :muted="doc.state === 'retired'"
          >
            <StatusBadge v-bind="labels.state(doc)" />
          </RecordListItem>
        </RecordList>
        <EmptyState
          v-else-if="d.recordKinds.length"
          icon="i-lucide-file-text"
          :title="t('governance.record-documents.none.title')"
          :description="t('governance.record-documents.none.description')"
        />
        <EmptyState
          v-else
          icon="i-lucide-file-text"
          :title="t('governance.record-documents.no-kinds.title')"
          :description="t('governance.record-documents.no-kinds.description')"
        />
      </div>
      <GovernanceDocumentDialog
        v-model:open="filingOpen"
        :kinds="d.kinds"
        :record="record"
        @saved="(id: string) => navigateTo(to({ id } as DocumentRow))"
      />
    </template>
  </DataBoundary>
</template>
