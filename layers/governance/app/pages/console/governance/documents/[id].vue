<!-- Document (screens, register): what it is, who owns it, when it is next reviewed and who reads it,
     then every version newest first with who uploaded and who signed it. Uploading a version is the
     main action; signing off, reviewing, publishing and retiring are in the menu, as on its row. -->
<script setup lang="ts">
import type { DocumentPermissions, VersionView } from '../../../../../server/register/detail'
import type { DocumentRow } from '../../../../../server/register/documents'

definePageMeta({ layout: 'console' })

interface DocumentView extends DocumentPermissions { document: DocumentRow, kindLabel: string, owner: string | null, versions: VersionView[] }

const { t } = useT()
const { day, dateTime } = useDates()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<DocumentView>(() => `/api/governance/documents/${encodeURIComponent(id.value)}`, { key: `governance:document:${id.value}` })
const labels = useDocumentLabels(() => data.value ? [{ id: data.value.document.kind, label: data.value.kindLabel }] : [])
const editing = ref(false)
const uploading = ref(false)
const actions = useDocumentActions(refresh, () => { uploading.value = true })
const withPermissions = computed(() => data.value ? { ...data.value.document, ...data.value } : null)
const trail = [{ label: t('governance.navigation.documents.label'), to: '/console/governance/documents' }]
const tabs = computed(() => [{ id: 'versions', label: t('governance.document-record.tab.versions') }])
const primary = computed(() => data.value?.mayUpload ? { label: t('governance.document-actions.upload'), icon: 'i-lucide-file-up' } : undefined)
const menu = computed(() => {
  const d = withPermissions.value
  if (!d) return []
  return [...(d.mayEdit ? [[{ label: t('governance.document-record.edit'), icon: 'i-lucide-pencil', onSelect: () => { editing.value = true } }]] : []), ...actions.items(d, false)]
})
const summary = computed(() => {
  const d = data.value?.document
  if (!d) return []
  return [
    { label: t('governance.document-form.kind'), value: labels.kindName(d.kind) },
    { label: t('governance.document-form.owner'), value: data.value!.owner ?? t('governance.document-record.no-owner') },
    { label: t('governance.document-record.next-review'), value: d.nextReviewOn ? day(d.nextReviewOn) : t('governance.document-record.no-review') },
    { label: t('governance.document-form.visibility'), value: t(`governance.visibilities.${d.visibility}`) },
    { label: t('governance.document-record.in-force'), value: d.current ? t('governance.document-record.version', { number: d.current }) : t('governance.document-record.none-in-force') },
  ]
})
function versionLine(v: VersionView): string {
  const page = v.policyVersion ? t('governance.document-record.policy-version', { number: v.policyVersion.number }) : null
  return [page, v.uploadedBy ? t('governance.document-record.uploaded-by', { name: v.uploadedBy, when: dateTime(v.createdAt) }) : dateTime(v.createdAt), v.changeNote].filter(Boolean).join(' · ')
}
function signOffLine(s: VersionView['signOffs'][number]): string {
  const who = [s.by, s.capacity].filter(Boolean).join(', ')
  return t(`governance.document-record.signed-${s.kind}`, { who, when: day(s.signedAt) })
}
const versionBadge = (v: VersionView, d: DocumentRow) => v.number === d.current
  ? { tone: 'success' as const, label: t('governance.document-record.in-force') }
  : v.number > (d.current ?? 0) && v.number === d.latest ? { tone: 'info' as const, label: t('governance.document-record.waiting') } : null
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <template #default="{ data: d }">
      <PageRecord
        :title="d.document.title"
        :status="labels.state(d.document)"
        :primary="primary"
        :actions="menu"
        :summary="summary"
        record-type="governance.document"
        :record-id="d.document.id"
        :tabs="tabs"
        :trail="trail"
        @primary="uploading = true"
      >
        <template #tab-versions>
          <div class="space-y-4">
            <RefusalNotice :refusal="actions.refusal.value" />
            <p
              v-if="d.document.summary"
              class="text-muted"
            >
              {{ d.document.summary }}
            </p>
            <RecordList
              v-if="d.versions.length"
              :label="t('governance.document-record.tab.versions')"
            >
              <RecordListItem
                v-for="v in d.versions"
                :key="v.id"
                icon="i-lucide-file"
                :name="t('governance.document-record.version', { number: v.number })"
                :description="versionLine(v)"
              >
                <StatusBadge
                  v-if="versionBadge(v, d.document)"
                  v-bind="versionBadge(v, d.document)!"
                />
                <UButton
                  v-if="v.url || v.policyVersion"
                  :to="v.url ?? v.policyVersion!.to"
                  target="_blank"
                  color="neutral"
                  variant="ghost"
                  icon="i-lucide-external-link"
                  :label="t('governance.document-record.open')"
                  :aria-label="t('governance.document-record.open-version', { number: v.number })"
                />
                <template
                  v-if="v.signOffs.length"
                  #below
                >
                  <ul class="text-sm text-muted space-y-1">
                    <li
                      v-for="(s, i) in v.signOffs"
                      :key="i"
                    >
                      {{ signOffLine(s) }}
                    </li>
                  </ul>
                </template>
              </RecordListItem>
            </RecordList>
            <EmptyState
              v-else
              icon="i-lucide-file-up"
              :title="t('governance.document-record.no-versions.title')"
              :description="t('governance.document-record.no-versions.description')"
            />
          </div>
        </template>
      </PageRecord>
      <GovernanceDocumentDialog
        v-model:open="editing"
        :kinds="[]"
        :document="d.document"
        @saved="refresh()"
      />
      <GovernanceVersionDialog
        v-model:open="uploading"
        :document="d.document"
        @saved="refresh()"
      />
    </template>
  </DataBoundary>
</template>
