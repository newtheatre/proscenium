<!-- Handover pack (screens, "Handover pack"): the checklist, the outgoing holder's notes and files, the
     post's documents and the sections other modules give, in the console or from Your posts. -->
<script setup lang="ts">
import type { PackDetail } from '../../server/handover/detail'

const { t } = useT()
const { day } = useDates()
const props = defineProps<{ id: string, trail: { label: string, to: string }[] }>()
const id = computed(() => props.id)
const { data, status, error, refresh } = await useAPI<PackDetail>(() => `/api/governance/handover/${encodeURIComponent(id.value)}`, { key: `governance:handover:${id.value}` })
const pack = useHandoverPack(() => id.value, refresh)
const tabs = [{ id: 'pack', label: t('governance.handover-record.tab') }]
const TONES = { open: 'warning', ready: 'info', received: 'success' } as const
const recordStatus = computed(() => data.value ? { tone: TONES[data.value.state], label: t(`governance.handover-states.${data.value.state}`) } : undefined)
const primary = computed(() => {
  const access = data.value?.access
  if (access?.ready) return { label: t('governance.handover-record.mark-ready'), icon: 'i-lucide-package-check' }
  if (access?.receive) return { label: t('governance.handover-record.receive'), icon: 'i-lucide-inbox' }
  return undefined
})
const summary = computed(() => {
  const d = data.value
  if (!d) return []
  return [
    { label: t('governance.handover-record.outgoing'), value: d.outgoing ?? t('governance.handover-list.vacant') },
    { label: t('governance.handover-record.incoming'), value: d.incoming ?? t('governance.handover-record.not-recorded') },
    { label: t('governance.handover-record.year-from'), value: day(d.yearFrom) },
    { label: t('governance.handover-record.grace-ends'), value: day(d.graceEnds) },
  ]
})
function act() {
  const d = data.value
  if (!d) return
  if (d.access.ready) void pack.ready(d.postName)
  else if (d.access.receive) void pack.receive(d.postName)
}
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
        :title="t('governance.handover-record.title', { post: d.postName })"
        :status="recordStatus"
        :primary="primary"
        :summary="summary"
        record-type="governance.handover-pack"
        :record-id="d.id"
        :tabs="tabs"
        :trail="props.trail"
        :checklist="false"
        @primary="act"
      >
        <template #tab-pack>
          <div class="space-y-8">
            <RefusalNotice :refusal="pack.refusal.value" />
            <GovernanceHandoverChecklist
              :items="d.items"
              :can-tick="d.access.tick"
              :can-add="d.access.write"
              :busy="pack.busy.value"
              @tick="pack.tick"
              @add="pack.addItem"
            />
            <GovernanceHandoverNotes
              :notes="d.notes"
              :can-write="d.access.write"
              :busy="pack.busy.value"
              @save="pack.saveNote"
              @remove="pack.removeNote"
            />
            <GovernanceHandoverAttachments
              :files="d.attachments"
              :can-write="d.access.write"
              :busy="pack.busy.value || pack.uploading.value"
              @add="pack.attach"
              @remove="pack.removeAttachment"
            />
            <GovernanceHandoverSections
              :documents="d.documents"
              :sections="d.sections"
              :live="d.state === 'open'"
            />
          </div>
        </template>
      </PageRecord>
    </template>
  </DataBoundary>
</template>
