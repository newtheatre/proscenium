<!-- Checklists (Front of house specification, part 5, "Console"): the lists worked through on the
     night, such as opening the house. Each list, with its items, is changed on a page of its own. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { Checklist } from '../../../../../composables/useChecklistForm'

const { t } = useT()
const write = useAct()
const { toRefusal } = useRefusal()
const undo = useUndo()
const { data, status, error, refresh } = await useAPI<{ checklists: Checklist[], archived?: Checklist[] }>('/api/front-of-house/checklists', { key: 'front-of-house:checklists' })
const { data: choices } = await useAPI<{ venues: { id: string, name: string }[] }>('/api/front-of-house/choices', { key: 'front-of-house:choices' })

const venueName = (id: string | null) => id ? choices.value?.venues.find(v => v.id === id)?.name ?? '' : t('front-of-house.any-venue')
const describe = (list: Checklist) => [t(`front-of-house.checklists.moment.${list.moment}`), venueName(list.venueId), t('front-of-house.checklists.items', { count: list.items.length })].join(' · ')
const pageOf = (list: Checklist) => `${CHECKLISTS_ADDRESS}/${encodeURIComponent(list.id)}`
const adding = `${CHECKLISTS_ADDRESS}/new`

const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
// Archiving asks nothing first: it is undone from its own toast, or later from the archived list.
async function setArchived(list: Checklist, archived: boolean) {
  refusal.value = null
  const call = (to: boolean) => write(`/api/front-of-house/checklists/${encodeURIComponent(list.id)}/${to ? 'archive' : 'restore'}`, { method: 'POST', body: {} })
  try {
    await call(archived)
    undo.offer(t(archived ? 'front-of-house.checklists.archived' : 'front-of-house.checklists.restored', { name: list.name }), async () => {
      await call(!archived)
      await refresh()
    })
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const showArchived = ref(false)

const actions = (list: Checklist): DropdownMenuItem[][] => [
  [{ label: t('front-of-house.edit'), icon: 'i-lucide-pencil', to: pageOf(list) }],
  [{ label: t('front-of-house.archive.button'), icon: 'i-lucide-archive', color: 'error', onSelect: () => { void setArchived(list, true) } }],
]
</script>

<template>
  <PageFrame
    :title="t('front-of-house.navigation.checklists.label')"
    :description="t('front-of-house.checklists.description')"
  >
    <template #primary>
      <UButton
        icon="i-lucide-plus"
        :to="adding"
        :label="t('front-of-house.checklists.add-button')"
      />
    </template>
    <div class="space-y-4">
      <RefusalNotice :refusal="refusal" />
      <DataBoundary
        :data="data"
        :status="status"
        :error="error"
        @retry="refresh()"
      >
        <template #default="{ data: d }">
          <div class="space-y-4">
            <EmptyState
              v-if="!d.checklists.length"
              :title="t('front-of-house.checklists.empty.title')"
              :description="t('front-of-house.checklists.empty.description')"
              icon="i-lucide-list-checks"
              :action="{ label: t('front-of-house.checklists.add-button'), icon: 'i-lucide-plus', to: adding }"
            />
            <RecordList
              v-else
              :label="t('front-of-house.navigation.checklists.label')"
            >
              <RecordListItem
                v-for="list in d.checklists"
                :key="list.id"
                :to="pageOf(list)"
                :name="list.name"
                :description="describe(list)"
              >
                <template #trailing>
                  <RowActions
                    :items="actions(list)"
                    :label="t('front-of-house.actions-for', { name: list.name })"
                  />
                </template>
              </RecordListItem>
            </RecordList>
            <CollapsibleDivider
              v-model:open="showArchived"
              :label="t('front-of-house.archived.label')"
              :count="d.archived?.length ?? 0"
            >
              <RecordList :label="t('front-of-house.checklists.archived-list')">
                <RecordListItem
                  v-for="list in d.archived"
                  :key="list.id"
                  :name="list.name"
                  :description="describe(list)"
                  muted
                >
                  <UButton
                    color="neutral"
                    variant="outline"
                    size="sm"
                    icon="i-lucide-archive-restore"
                    :label="t('front-of-house.restore.button')"
                    :aria-label="t('front-of-house.restore.named', { name: list.name })"
                    loading-auto
                    @click="setArchived(list, false)"
                  />
                </RecordListItem>
              </RecordList>
            </CollapsibleDivider>
          </div>
        </template>
      </DataBoundary>
    </div>
  </PageFrame>
</template>
