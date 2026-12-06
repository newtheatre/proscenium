<!-- The item page's Inspections tab (S2): each kind that is due, with Record, Excuse or Apply again,
     and every result below with Correct. A correction supersedes; nothing is edited (N9). -->
<script setup lang="ts">
import { EXCUSE_REASONS, type ExcuseReason } from '../../shared/inspections'
import type { ItemPage } from '../../shared/items'

const props = defineProps<{ page: ItemPage }>()
const emit = defineEmits<{ changed: [] }>()
const { t } = useT()
const page = computed(() => props.page)
const { dues } = useItemPage(page)
const refresh = async () => emit('changed')
const { refusal, busy, recording, excusing, attaching, notMet, results, startRecord, startCorrect, record, overrideAndRecord, setApplies, wantsCertificate, attach } = useItemInspections(page, refresh)
const file = ref<File | null>(null)
const attachingOpen = computed({ get: () => !!attaching.value, set: (v) => { if (!v) attaching.value = null } })
watch(attaching, () => { file.value = null })
const reason = ref<ExcuseReason | undefined>()
const reasons = computed(() => EXCUSE_REASONS.map(r => ({ value: r, label: t(`inventory.inspection.excuse-reasons.${r}`) })))
const recordingOpen = computed({ get: () => !!recording.value, set: (v) => { if (!v) recording.value = null } })
const excusingOpen = computed({ get: () => !!excusing.value, set: (v) => { if (!v) excusing.value = null } })
watch(excusing, () => { reason.value = undefined })
const certificateForm = useFormRef('certificateForm')
const excuseForm = useFormRef('excuseForm')
const excuse = async () => { if (excusing.value && reason.value) await setApplies(excusing.value.kindId, false, reason.value) }

const live = computed(() => props.page.item.state !== 'disposed' && props.page.item.state !== 'missing')
function resultActions(r: (typeof results.value)[number]) {
  return [
    [{ label: t('inventory.inspection.correct'), icon: 'i-lucide-pencil', onSelect: () => startCorrect(r) }],
    wantsCertificate(r) ? [{ label: t('inventory.inspection.add-certificate'), icon: 'i-lucide-file-plus', onSelect: () => { attaching.value = { inspectionId: r.id, kind: r.kind } } }] : [],
  ].filter(g => g.length)
}
function dueActions(d: (typeof dues.value)[number]) {
  return [
    props.page.inspecting && d.applies && live.value ? [{ label: t('inventory.inspection.record'), icon: 'i-lucide-clipboard-pen', onSelect: () => startRecord(d.kindId) }] : [],
    props.page.editable && d.applies && d.source === 'category' ? [{ label: t('inventory.inspection.excuse'), icon: 'i-lucide-circle-slash', onSelect: () => { excusing.value = { kindId: d.kindId, kind: d.kind } } }] : [],
    props.page.editable && !d.applies ? [{ label: t('inventory.inspection.apply-again'), icon: 'i-lucide-rotate-ccw', onSelect: () => setApplies(d.kindId, true) }] : [],
  ].filter(g => g.length)
}
</script>

<template>
  <div class="space-y-6">
    <RefusalNotice
      v-if="!attaching && !excusing"
      :refusal="refusal"
    />
    <UButton
      v-if="notMet"
      color="neutral"
      variant="outline"
      :label="t('inventory.inspection.override')"
      @click="overrideAndRecord()"
    />
    <EmptyState
      v-if="!dues.length"
      icon="i-lucide-clipboard-check"
      :title="t('inventory.item.no-inspections')"
    />
    <RecordList
      v-else
      :label="t('inventory.item.tab.inspections')"
    >
      <RecordListItem
        v-for="u in dues"
        :key="u.kindId"
        icon="i-lucide-clipboard-check"
        :name="u.kind"
        :muted="!u.applies"
      >
        <StatusBadge
          :tone="u.failed ? 'danger' : u.tone"
          :label="u.failed ? t('inventory.inspection.retest') : u.when"
        />
        <RowActions
          v-if="dueActions(u).length"
          :items="dueActions(u)"
          :label="t('inventory.inspection.actions', { kind: u.kind })"
        />
      </RecordListItem>
    </RecordList>
    <PageSection
      v-if="results.length"
      :title="t('inventory.inspection.results')"
    >
      <RecordList
        flush
        :label="t('inventory.inspection.results')"
      >
        <RecordListItem
          v-for="r in results"
          :key="r.id"
          :icon="r.result === 'pass' ? 'i-lucide-circle-check' : 'i-lucide-circle-x'"
          :name="r.name"
          :description="r.description"
          :muted="r.superseded"
        >
          <UButton
            v-if="r.certificate"
            color="neutral"
            variant="ghost"
            size="sm"
            icon="i-lucide-file-check"
            :label="t('inventory.inspection.certificate')"
            :aria-label="t('inventory.inspection.certificate-named', { kind: r.kind })"
            :to="r.certificate.url"
            target="_blank"
            external
          />
          <StatusBadge
            v-if="r.superseded"
            tone="neutral"
            :label="t('inventory.inspection.corrected')"
          />
          <RowActions
            v-else-if="page.inspecting"
            :items="resultActions(r)"
            :label="t('inventory.inspection.result-actions', { kind: r.kind })"
          />
        </RecordListItem>
      </RecordList>
    </PageSection>
    <InventoryInspectionDialog
      v-if="recording"
      v-model:open="recordingOpen"
      :kind="recording.kind"
      :kind-id="recording.kindId"
      :today="page.today"
      :contractor-allowed="recording.contractorAllowed"
      :certificate="recording.certificate"
      :supersedes-id="recording.supersedesId"
      :busy="busy"
      @save="record"
    />
    <UModal
      v-model:open="attachingOpen"
      :title="t('inventory.inspection.add-certificate-title', { kind: attaching?.kind ?? '' })"
    >
      <template #body>
        <UForm
          id="inventory-certificate"
          ref="certificateForm"
          class="space-y-4"
          :state="{ file }"
          :validate="() => needs({ file })"
          novalidate
          @submit="attach(file)"
        >
          <RefusalNotice :refusal="refusal" />
          <UFormField
            name="file"
            :label="t('inventory.inspection.certificate')"
            :help="t('inventory.inspection.certificate-help')"
            required
          >
            <UFileUpload
              v-model="file"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              :label="t('inventory.inspection.certificate-drop')"
              layout="list"
            />
          </UFormField>
        </UForm>
      </template>
      <template #footer>
        <UButton
          type="submit"
          form="inventory-certificate"
          :loading="certificateForm?.loading"
          :label="t('inventory.inspection.add-certificate')"
        />
      </template>
    </UModal>
    <UModal
      v-model:open="excusingOpen"
      :title="t('inventory.inspection.excuse-title', { kind: excusing?.kind ?? '' })"
    >
      <template #body>
        <UForm
          id="inventory-excuse"
          ref="excuseForm"
          class="space-y-4"
          :state="{ reason }"
          :validate="() => needs({ reason })"
          novalidate
          @submit="excuse"
        >
          <RefusalNotice :refusal="refusal" />
          <UFormField
            name="reason"
            :label="t('inventory.inspection.excuse-reason')"
            :help="t('inventory.inspection.excuse-help')"
            required
          >
            <USelect
              v-model="reason"
              :items="reasons"
              :placeholder="t('inventory.inspection.excuse-choose')"
            />
          </UFormField>
        </UForm>
      </template>
      <template #footer>
        <UButton
          type="submit"
          form="inventory-excuse"
          :loading="excuseForm?.loading"
          :label="t('inventory.inspection.excuse')"
        />
      </template>
    </UModal>
  </div>
</template>
