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
const { refusal, busy, recording, excusing, notMet, results, startRecord, startCorrect, record, overrideAndRecord, setApplies } = useItemInspections(page, refresh)
const reason = ref<ExcuseReason | undefined>()
const reasons = computed(() => EXCUSE_REASONS.map(r => ({ value: r, label: t(`inventory.inspection.excuse-reasons.${r}`) })))
const recordingOpen = computed({ get: () => !!recording.value, set: (v) => { if (!v) recording.value = null } })
const excusingOpen = computed({ get: () => !!excusing.value, set: (v) => { if (!v) excusing.value = null } })
watch(excusing, () => { reason.value = undefined })

const live = computed(() => props.page.item.state !== 'disposed' && props.page.item.state !== 'missing')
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
    <RefusalNotice :refusal="refusal" />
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
      <RecordList :label="t('inventory.inspection.results')">
        <RecordListItem
          v-for="r in results"
          :key="r.id"
          :icon="r.result === 'pass' ? 'i-lucide-circle-check' : 'i-lucide-circle-x'"
          :name="r.name"
          :description="r.description"
          :muted="r.superseded"
        >
          <StatusBadge
            v-if="r.superseded"
            tone="neutral"
            :label="t('inventory.inspection.corrected')"
          />
          <RowActions
            v-else-if="page.inspecting"
            :items="[[{ label: t('inventory.inspection.correct'), icon: 'i-lucide-pencil', onSelect: () => startCorrect(r) }]]"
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
      :supersedes-id="recording.supersedesId"
      :busy="busy"
      @save="record"
    />
    <UModal
      v-model:open="excusingOpen"
      :title="t('inventory.inspection.excuse-title', { kind: excusing?.kind ?? '' })"
    >
      <template #body>
        <UFormField
          :label="t('inventory.inspection.excuse-reason')"
          :help="t('inventory.inspection.excuse-help')"
        >
          <USelect
            v-model="reason"
            :items="reasons"
            :placeholder="t('inventory.inspection.excuse-choose')"
          />
        </UFormField>
      </template>
      <template #footer>
        <UButton
          :label="t('inventory.inspection.excuse')"
          :disabled="!reason"
          @click="excusing && reason && setApplies(excusing.kindId, false, reason)"
        />
      </template>
    </UModal>
  </div>
</template>
