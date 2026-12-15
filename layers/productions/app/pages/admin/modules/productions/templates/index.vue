<!-- Production templates (S11, PD-11): named lists of tasks and milestones a production starts from, one
     the default for each kind of production. Archived ones sit below a divider. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { TemplateRow } from '../../../../../../shared/productions'

const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { offer } = useUndo()
const toast = useToast()
const { data, status, error, refresh } = await useAPI<{ templates: TemplateRow[] }>('/api/productions/templates', { key: 'productions:templates' })
const live = computed(() => (data.value?.templates ?? []).filter(x => !x.archived))
const archived = computed(() => (data.value?.templates ?? []).filter(x => x.archived))
const describe = (x: TemplateRow) => [
  t('productions.templates.items', { count: x.items }),
  x.defaultForKind ? t('productions.templates.default-for', { kind: t(`productions.kinds.${x.defaultForKind}`) }) : null,
].filter(Boolean).join(' · ')

const open = ref(false)
async function create(name: string, idempotency: string) {
  const { id } = await $api<{ id: string }>('/api/productions/templates', { method: 'POST', headers: { 'idempotency-key': idempotency }, body: { name } })
  await navigateTo(`/admin/modules/productions/templates/${id}`)
}
async function setArchived(x: TemplateRow, value: boolean) {
  await $api(`/api/productions/templates/${x.id}` as string, { method: 'PATCH', body: { archived: value } })
  await refresh()
}
async function archive(x: TemplateRow, value: boolean) {
  try {
    await setArchived(x, value)
    if (value) offer(t('productions.templates.archived-toast', { name: x.name }), () => setArchived(x, false))
  }
  catch (e) {
    const r = toRefusal(e)
    toast.add({ title: r.reason, description: r.remedy, color: 'error' })
  }
}
const actions = (x: TemplateRow): DropdownMenuItem[] => [
  { label: t('productions.templates.open'), icon: 'i-lucide-arrow-right', to: `/admin/modules/productions/templates/${x.id}` },
  x.archived
    ? { label: t('productions.positions.restore'), icon: 'i-lucide-archive-restore', onSelect: () => archive(x, false) }
    : { label: t('productions.positions.archive'), icon: 'i-lucide-archive', onSelect: () => archive(x, true) },
]
</script>

<template>
  <PageFrame
    :title="t('productions.navigation.templates.label')"
    :description="t('productions.templates.help')"
  >
    <template #primary>
      <PageActions :actions="[{ label: t('productions.templates.new'), icon: 'i-lucide-plus', onSelect: () => { open = true } }]" />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.templates.length"
        icon="i-lucide-list-checks"
        :title="t('productions.templates.empty')"
      />
      <div
        v-else
        class="space-y-4"
      >
        <RecordList :label="t('productions.navigation.templates.label')">
          <RecordListItem
            v-for="x in live"
            :key="x.id"
            :to="`/admin/modules/productions/templates/${x.id}`"
            icon="i-lucide-list-checks"
            :name="x.name"
            :description="describe(x)"
          >
            <template #trailing>
              <RowActions
                :items="actions(x)"
                :label="t('productions.templates.actions', { name: x.name })"
              />
            </template>
          </RecordListItem>
        </RecordList>
        <CollapsibleDivider
          :label="t('productions.positions.archived')"
          :count="archived.length"
        >
          <RecordList :label="t('productions.positions.archived')">
            <RecordListItem
              v-for="x in archived"
              :key="x.id"
              :to="`/admin/modules/productions/templates/${x.id}`"
              icon="i-lucide-list-checks"
              :name="x.name"
              :description="describe(x)"
              muted
            >
              <template #trailing>
                <RowActions
                  :items="actions(x)"
                  :label="t('productions.templates.actions', { name: x.name })"
                />
              </template>
            </RecordListItem>
          </RecordList>
        </CollapsibleDivider>
      </div>
    </DataBoundary>
    <ProductionsTemplateNameDialog
      v-model:open="open"
      :title="t('productions.templates.new')"
      :submit-label="t('productions.templates.create')"
      :save="create"
    />
  </PageFrame>
</template>
