<script setup lang="ts">
// One programme import (C-63) as a record: its names mapped, the preview of what would come in and
// what cannot, then applied as drafts; undone while nothing it made has left draft.
import type { ImportView } from '../../../../../shared/programme-import'

const { t } = useT()
const dates = useDates()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { confirm, confirmTicked } = useConfirm()
const toast = useToast()
const { data, status, error, refresh, refusal, working, map, apply, undo } = await useProgrammeImport(id)
const TONES = { previewed: 'info', applying: 'warning', applied: 'success', undoing: 'warning', undone: 'neutral', failed: 'danger' } as const

const record = computed(() => data.value ?? null)
const placed = (i: ImportView) => i.summary.new + i.summary.updated + i.summary.unchanged
const title = (i: ImportView) => t('core.imports.listed-name', { kind: t(`core.imports.kinds.${i.kind}`), date: dates.day(i.createdAt) })

const primary = computed(() => {
  const i = record.value
  if (!i) return undefined
  if (i.state === 'previewed') {
    const hint = i.summary.refused.length ? t('core.imports.apply-hint-refused') : !i.summary.new && !i.summary.updated ? t('core.imports.apply-hint-nothing') : undefined
    return { label: t('core.imports.apply'), icon: 'i-lucide-file-check', hint }
  }
  if (i.state === 'applied' || i.state === 'failed')
    return { label: t('core.imports.undo'), icon: 'i-lucide-undo-2', hint: i.blockers.length ? t('core.imports.undo-hint') : undefined }
  return undefined
})

async function onPrimary() {
  const i = record.value
  if (!i || primary.value?.hint) return
  if (i.state === 'previewed') {
    const consequence = t('core.imports.apply-consequence', { made: i.summary.new, updated: i.summary.updated })
    const request = { verb: t('core.imports.apply'), thing: t('core.imports.this-import'), consequence, button: t('core.imports.apply-button'), tone: 'primary' as const }
    // Ruling R3: one explicit answer, never ticked for them, covers every production the import makes.
    const answer = i.summary.new ? await confirmTicked({ ...request, tick: { label: t('core.imports.confirm-none'), ticked: false } }) : await confirm(request) && { ticked: false }
    if (!answer) return
    if (await apply(answer.ticked)) toast.add({ title: t('core.imports.applying-toast'), color: 'success' })
    return
  }
  const consequence = t('core.imports.undo-consequence', { productions: i.made.productions, performances: i.made.performances })
  if (!await confirm({ verb: t('core.imports.undo'), thing: t('core.imports.this-import'), consequence, button: t('core.imports.undo-button') })) return
  if (await undo()) toast.add({ title: t('core.imports.undoing-toast'), color: 'success' })
}

const summary = computed(() => {
  const i = record.value
  if (!i) return []
  const facts: { label: string, value: string, to?: string }[] = [{ label: t('core.imports.season'), value: i.season.name, to: `/console/programme/productions?seasonId=${i.season.id}` }]
  if (i.collection) facts.push({ label: t('core.imports.collection'), value: i.collection.name })
  if (i.state === 'previewed')
    return [
      ...facts, ...(['new', 'updated', 'unchanged'] as const).map(k => ({ label: t(`core.imports.facts.${k}`), value: String(i.summary[k]) })), { label: t('core.imports.facts.refused'), value: String(i.summary.refused.length) },
      ...(i.summary.unscheduled ? [{ label: t('core.imports.facts.unscheduled'), value: String(i.summary.unscheduled) }] : []),
    ]
  return [...facts, { label: t('core.imports.facts.productions'), value: String(i.made.productions) }, { label: t('core.imports.facts.performances'), value: String(i.made.performances) }]
})
const tabs = computed(() => [{ id: 'import', label: t('core.imports.tab') }])
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <PageRecord
      v-if="record"
      :title="title(record)"
      :status="{ label: t(`core.imports.states.${record.state}`), tone: TONES[record.state] }"
      :primary="primary"
      :summary="summary"
      record-type="core.import"
      :record-id="record.id"
      :tabs="tabs"
      :trail="[{ label: t('core.imports.title'), to: '/console/programme/import' }]"
      :checklist="false"
      @primary="onPrimary"
    >
      <template #tab-import>
        <div class="space-y-8">
          <RefusalNotice :refusal="refusal" />
          <UAlert
            v-if="working"
            color="info"
            variant="subtle"
            icon="i-lucide-loader"
            :title="record.state === 'applying' ? t('core.imports.applying', { done: record.done, count: placed(record) }) : t('core.imports.undoing', { done: record.done })"
            :description="t('core.imports.working-help')"
          />
          <UAlert
            v-if="record.state === 'failed'"
            color="error"
            variant="subtle"
            :title="t('core.imports.failed', { done: record.done })"
            :description="record.failure ?? undefined"
          />
          <ProgrammeImportProblems :of="record" />
          <PageSection
            v-if="record.state === 'previewed'"
            :title="t('core.imports.mapping')"
            :description="t('core.imports.mapping-help')"
          >
            <ProgrammeImportMapping
              :of="record"
              @save="map"
            />
          </PageSection>
          <p
            v-if="record.state === 'previewed' && !record.fileKept"
            class="text-sm text-muted"
          >
            {{ t('core.imports.file-gone') }}
          </p>
        </div>
      </template>
    </PageRecord>
  </DataBoundary>
</template>
