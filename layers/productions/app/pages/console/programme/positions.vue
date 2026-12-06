<!-- Positions (S10, PD-01): the theatre's jobs on a production, by department in the vocabulary's order,
     each marked lead or credited by character, with any training it needs (PD-42). Archived ones sit below a divider and stay on old teams. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { PositionRow } from '../../../../shared/productions'

interface Choice { id: string, label: string }
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { offer } = useUndo()
const toast = useToast()
const { data, status, error, refresh } = await useAPI<{ positions: PositionRow[], departments: Choice[], sections: Choice[], requirementOptions: { value: string, label: string }[], requirementLabels: Record<string, string> }>('/api/productions/positions', { key: 'productions:positions' })
const live = computed(() => (data.value?.positions ?? []).filter(p => !p.archived))
const archived = computed(() => (data.value?.positions ?? []).filter(p => p.archived))
const groups = computed(() => (data.value?.departments ?? [])
  .map(d => ({ ...d, positions: live.value.filter(p => p.departmentTermId === d.id) }))
  .filter(d => d.positions.length))
const describe = (p: PositionRow) => [
  p.lead ? t('productions.positions.lead') : null,
  p.perCharacter ? t('productions.positions.per-character') : null,
  p.creditRole ? t('productions.positions.credited-as', { role: p.creditRole }) : null,
  p.requirements.length ? t('productions.positions.requires', { what: p.requirements.map(r => data.value?.requirementLabels[r] ?? r).join(', ') }) : null,
].filter(Boolean).join(' · ') || undefined

const editing = ref<PositionRow | null>(null)
const open = ref(false)
function start(p: PositionRow | null) {
  editing.value = p
  open.value = true
}
async function setArchived(p: PositionRow, value: boolean) {
  await $api(`/api/productions/positions/${p.id}` as string, { method: 'PATCH', body: { archived: value } })
  await refresh()
}
async function archive(p: PositionRow, value: boolean) {
  try {
    await setArchived(p, value)
    if (value) offer(t('productions.positions.archived-toast', { name: p.name }), () => setArchived(p, false))
  }
  catch (e) {
    const r = toRefusal(e)
    toast.add({ title: r.reason, description: r.remedy, color: 'error' })
  }
}
const actions = (p: PositionRow): DropdownMenuItem[] => [
  { label: t('productions.positions.edit-short'), icon: 'i-lucide-pencil', onSelect: () => start(p) },
  p.archived
    ? { label: t('productions.positions.restore'), icon: 'i-lucide-archive-restore', onSelect: () => archive(p, false) }
    : { label: t('productions.positions.archive'), icon: 'i-lucide-archive', onSelect: () => archive(p, true) },
]
</script>

<template>
  <PageFrame
    :title="t('productions.navigation.positions.label')"
    :description="t('productions.positions.help')"
  >
    <template #primary>
      <PageActions :actions="[{ label: t('productions.positions.new'), icon: 'i-lucide-plus', onSelect: () => start(null) }]" />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.positions.length"
        icon="i-lucide-id-card"
        :title="t('productions.positions.empty')"
      />
      <div
        v-else
        class="space-y-6"
      >
        <PageSection
          v-for="d in groups"
          :key="d.id"
          :title="d.label"
        >
          <RecordList
            :label="d.label"
            flush
          >
            <RecordListItem
              v-for="p in d.positions"
              :key="p.id"
              icon="i-lucide-id-card"
              :name="p.name"
              :description="describe(p)"
            >
              <RowActions
                :items="actions(p)"
                :label="t('productions.positions.actions', { name: p.name })"
              />
            </RecordListItem>
          </RecordList>
        </PageSection>
        <CollapsibleDivider
          :label="t('productions.positions.archived')"
          :count="archived.length"
        >
          <RecordList :label="t('productions.positions.archived')">
            <RecordListItem
              v-for="p in archived"
              :key="p.id"
              icon="i-lucide-id-card"
              :name="p.name"
              :description="describe(p)"
              muted
            >
              <RowActions
                :items="actions(p)"
                :label="t('productions.positions.actions', { name: p.name })"
              />
            </RecordListItem>
          </RecordList>
        </CollapsibleDivider>
      </div>
    </DataBoundary>
    <ProductionsPositionDialog
      v-model:open="open"
      :position="editing"
      :departments="data?.departments ?? []"
      :sections="data?.sections ?? []"
      :requirement-options="data?.requirementOptions ?? []"
      :requirement-labels="data?.requirementLabels ?? {}"
      @saved="refresh()"
    />
  </PageFrame>
</template>
