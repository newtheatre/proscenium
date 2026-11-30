<!-- S8 Subscribers (COM-10, COM-11, COM-26): who is on one list, by state and how they joined. Each
     load is an audited read. Search finds a person by name, or someone who joined signed out by their
     whole address. Add a person and taking someone off need subscriber.manage; the export, which is
     every subscribed person with a manage link each, needs subscriber.export. -->
<script setup lang="ts">
import { subscribersList } from '../../../../../../shared/lists'
import type { ListPage, SubscriberRow } from '../../../../../../shared/views'

definePageMeta({ layout: 'console' })
const { t } = useT()
const { day } = useDates()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { $api } = useNuxtApp()
const { confirm } = useConfirm()
const toast = useToast()
const { toRefusal } = useRefusal()
const { data: page } = await useAPI<ListPage>(() => `/api/communications/lists/${id.value}`, { key: `communications:list:${id.value}` })
const route_ = computed(() => `/api/communications/lists/${id.value}/subscribers`)
const reload = () => refreshNuxtData(`core:list:${route_.value}`)
const adding = ref(false)
const TONES = { subscribed: 'success', pending: 'warning', unsubscribed: 'neutral' } as const

const list = computed(() => ({
  ...subscribersList,
  filters: Object.fromEntries(Object.entries(subscribersList.filters).map(([key, f]) => [key, { ...f, label: t(`communications.subscribers.column.${key}`), options: f.options.map(o => ({ value: o.value, label: t(`communications.subscribers.${key}.${o.value}`) })) }])),
  sorts: { since: { ...subscribersList.sorts.since, label: t('communications.subscribers.column.since') } },
  columns: Object.fromEntries(Object.entries(subscribersList.columns).map(([key, c]) => [key, { ...c, label: t(`communications.subscribers.column.${key}`) }])),
  views: Object.fromEntries(Object.entries(subscribersList.views).map(([key, v]) => [key, { ...v, label: t(`communications.subscribers.view.${key}`) }])),
}))
const actions = computed(() => page.value?.canManageSubscribers && page.value.list.state === 'active' && page.value.list.joinMode !== 'automatic'
  ? [{ label: t('communications.subscribers.add'), icon: 'i-lucide-user-plus', onSelect: () => { adding.value = true } }]
  : [])

async function remove(row: SubscriberRow) {
  if (!(await confirm({ verb: t('communications.subscribers.remove-verb'), thing: row.name, consequence: t('communications.subscribers.remove-consequence'), button: t('communications.subscribers.remove') }))) return
  try {
    await $api(`${route_.value}/${row.id}/remove`, { method: 'POST', body: {} })
    toast.add({ title: t('communications.subscribers.removed', { name: row.name }), color: 'success' })
    await reload()
  }
  catch (e) {
    toast.add({ title: toRefusal(e).reason, color: 'error' })
  }
}
const rowActions = (row: SubscriberRow) => page.value?.canManageSubscribers && row.state !== 'unsubscribed'
  ? [{ label: t('communications.subscribers.remove'), icon: 'i-lucide-user-minus', onSelect: () => { void remove(row) } }]
  : []
</script>

<template>
  <PageList
    :title="page ? t('communications.subscribers.title-of', { list: page.list.name }) : t('communications.subscribers.title')"
    :trail="[{ label: t('communications.navigation.lists.label'), to: '/console/communications/lists' }, ...(page ? [{ label: page.list.name, to: `/console/communications/lists/${id}` }] : [])]"
    :route="route_"
    :list="list"
    :row-label="(row: SubscriberRow) => row.name"
    :row-actions="rowActions"
    :export-route="`${route_}/export`"
    :can-export="page?.canExport ?? false"
    :empty="{ title: t('communications.subscribers.empty.title'), description: t('communications.subscribers.empty.description'), icon: 'i-lucide-users' }"
  >
    <template #primary>
      <PageActions :actions="actions" />
    </template>
    <template #card-description="{ row }">
      <span class="inline-flex flex-wrap items-center gap-x-2 gap-y-1">
        <StatusBadge
          :tone="TONES[(row as SubscriberRow).state]"
          :label="t(`communications.subscribers.state.${(row as SubscriberRow).state}`)"
        />
        <span>{{ t(`communications.subscribers.source.${(row as SubscriberRow).source}`) }}</span>
      </span>
    </template>
    <template #cell-state="{ row }">
      <StatusBadge
        :tone="TONES[(row as SubscriberRow).state]"
        :label="t(`communications.subscribers.state.${(row as SubscriberRow).state}`)"
      />
    </template>
    <template #cell-source="{ row }">
      {{ t(`communications.subscribers.source.${(row as SubscriberRow).source}`) }}
    </template>
    <template #cell-since="{ row }">
      {{ day((row as SubscriberRow).since) }}
    </template>
    <CommunicationsAddSubscriber
      v-if="page"
      v-model:open="adding"
      :list="page.list"
      @added="reload"
    />
  </PageList>
</template>
