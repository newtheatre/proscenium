<!-- S7 List: who it is for and how many are on it, its details, and its consent wording. Archiving
     asks first and says what stops, then offers Undo; an archived list can be unarchived. -->
<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { ListPage } from '../../../../../../shared/views'

const { t } = useT()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { $api } = useNuxtApp()
const { confirm } = useConfirm()
const { toRefusal } = useRefusal()
const { offer } = useUndo()
const { data, status, error, refresh } = await useAPI<ListPage>(() => `/api/communications/lists/${id.value}`, { key: `communications:list:${id.value}` })
const list = computed(() => data.value?.list ?? null)
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)

const move = (listId: string, to: 'archive' | 'unarchive') => $api(`/api/communications/lists/${listId}/${to}` as string, { method: 'POST', body: {} })

async function setArchived(archived: boolean) {
  const l = list.value!
  if (archived && !(await confirm({ verb: t('communications.lists.archive-verb'), thing: l.name, consequence: t('communications.lists.archive-consequence'), button: t('communications.lists.archive') }))) return
  refusal.value = null
  try {
    await move(l.id, archived ? 'archive' : 'unarchive')
    offer(t(archived ? 'communications.lists.archived-done' : 'communications.lists.unarchived-done', { name: l.name }), async () => (await move(l.id, archived ? 'unarchive' : 'archive'), await refresh()))
    await refresh()
  }
  catch (e) {
    refusal.value = toRefusal(e)
  }
}
const actions = computed<DropdownMenuItem[][]>(() => {
  if (!data.value?.canManage || !list.value) return []
  return list.value.state === 'active'
    ? [[{ label: t('communications.lists.archive'), icon: 'i-lucide-archive', onSelect: () => { void setArchived(true) } }]]
    : [[{ label: t('communications.lists.unarchive'), icon: 'i-lucide-archive-restore', onSelect: () => { void setArchived(false) } }]]
})
const summary = computed(() => {
  const l = list.value
  if (!l) return []
  return [
    { label: t('communications.lists.side-label'), value: t(`communications.lists.side.${l.side}`) },
    { label: t('communications.lists.join-label'), value: t(`communications.lists.join.${l.joinMode}`) },
    { label: t('communications.lists.basis-label'), value: t(`communications.lists.basis.${l.basis}`) },
    { label: t('communications.lists.subscribed'), value: String(l.counts.subscribed) },
    { label: t('communications.lists.pending'), value: String(l.counts.pending) },
    { label: t('communications.lists.unsubscribed'), value: String(l.counts.unsubscribed) },
  ]
})
const tabs = computed(() => [
  { id: 'overview', label: t('communications.lists.tabs.overview') },
  { id: 'wording', label: t('communications.lists.tabs.wording') },
])
</script>

<template>
  <DataBoundary
    :data="data"
    :status="status"
    :error="error"
    @retry="refresh()"
  >
    <PageRecord
      v-if="data && list"
      :title="list.name"
      :status="list.state === 'archived' ? { label: t('core.states.archived'), tone: 'info' } : undefined"
      :actions="actions"
      :summary="summary"
      record-type="communications.list"
      :record-id="list.id"
      :tabs="tabs"
      :trail="[{ label: t('communications.navigation.lists.label'), to: '/console/communications/lists' }]"
      :checklist="false"
    >
      <template #tab-overview>
        <div class="space-y-4">
          <RefusalNotice :refusal="refusal" />
          <UButton
            v-if="data.canSeeSubscribers"
            :to="`/console/communications/lists/${list.id}/subscribers`"
            icon="i-lucide-users"
            variant="outline"
            class="max-sm:w-full max-sm:justify-center"
            :label="t('communications.subscribers.see', { count: list.counts.subscribed })"
          />
          <CommunicationsListDetails
            :page="data"
            @saved="refresh()"
          />
        </div>
      </template>
      <template #tab-wording>
        <CommunicationsWordings
          :page="data"
          @published="refresh()"
        />
      </template>
    </PageRecord>
  </DataBoundary>
</template>
