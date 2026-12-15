<!-- A webhook's delivery log, a page at a time, where a failed delivery can be tried again. The page
     calls `refresh` after a change that adds to the log (pausing, resuming). -->
<script setup lang="ts">
import type { WebhookDelivery } from '../../server/webhooks/service'

const props = defineProps<{ webhookId: string }>()
const { t } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()
const { brief } = useDates()
const toast = useToast()

const page = ref(1)
const PAGE_SIZE = 50 // not-policy: a page of the log
const id = computed(() => props.webhookId)
// Exposed before the fetch is awaited, as Vue requires; it calls the fetch's own refresh once it is set.
let refreshLog = async () => {}
defineExpose({ refresh: () => refreshLog() })
const { data: log, refresh } = await useAPI<{ rows: WebhookDelivery[], total: number }>(() => `/api/core/webhooks/${id.value}/deliveries`, {
  key: computed(() => `core:webhook-log:${id.value}:${page.value}`),
  query: computed(() => ({ page: page.value, size: PAGE_SIZE })),
  watch: [id, page],
})
refreshLog = refresh

const deliveryTone = { queued: 'info', sending: 'info', sent: 'success', retrying: 'warning', failed: 'danger' } as const
const toneOf = (d: WebhookDelivery) => deliveryTone[d.state]
const columns = computed(() => [
  { accessorKey: 'createdAt', header: t('core.webhooks.log-when') },
  { accessorKey: 'eventName', header: t('core.webhooks.log-event') },
  { accessorKey: 'state', header: t('core.webhooks.log-state') },
  { accessorKey: 'attempts', header: t('core.webhooks.log-tries') },
  { id: 'answer', header: t('core.webhooks.log-answer') },
  { id: 'actions' },
])
function answer(d: WebhookDelivery): string {
  if (d.lastError && d.lastError !== 'status') return t(`core.webhooks.error.${d.lastError}`)
  return d.responseStatus ? String(d.responseStatus) : t('core.webhooks.log-no-answer')
}
const refusal = ref<ReturnType<typeof toRefusal> | null>(null)
async function retry(d: WebhookDelivery) {
  refusal.value = null
  try {
    await $api(`/api/core/webhooks/${id.value}/deliveries/${d.id}/retry` as '/api/core/webhooks/:id/deliveries/:delivery/retry', { method: 'POST', body: {} })
  }
  catch (e) {
    refusal.value = toRefusal(e)
    return
  }
  toast.add({ title: t('core.webhooks.retried'), color: 'success' })
  await refresh()
}
</script>

<template>
  <PageSection
    :title="t('core.webhooks.log')"
    :description="t('core.webhooks.log-help')"
  >
    <RefusalNotice :refusal="refusal" />
    <p
      v-if="!log?.rows.length"
      class="text-sm text-muted"
    >
      {{ t('core.webhooks.log-empty') }}
    </p>
    <template v-else>
      <TableOrList
        :rows="log.rows"
        flush
        :columns="columns"
        :label="t('core.webhooks.log')"
      >
        <template #item="{ row: d }">
          <RecordListItem
            :name="d.eventName"
            :description="[brief(d.createdAt), t('core.webhooks.log-tries-count', { count: d.attempts }), answer(d)].join(' · ')"
          >
            <StatusBadge
              :tone="toneOf(d)"
              :label="t(`core.webhooks.delivery.${d.state}`)"
            />
            <UButton
              v-if="d.state === 'failed'"
              size="sm"
              color="neutral"
              variant="outline"
              :label="t('core.webhooks.retry')"
              loading-auto
              @click="retry(d)"
            />
            <template
              v-if="d.state === 'retrying' && d.nextAttemptAt"
              #below
            >
              <p class="text-xs text-muted">
                {{ t('core.webhooks.log-next', { when: brief(d.nextAttemptAt) }) }}
              </p>
            </template>
          </RecordListItem>
        </template>
        <template #createdAt-cell="{ row }">
          {{ brief(row.original.createdAt) }}
        </template>
        <template #eventName-cell="{ row }">
          <span class="font-mono text-xs">{{ row.original.eventName }}</span>
        </template>
        <template #state-cell="{ row }">
          <StatusBadge
            :tone="toneOf(row.original)"
            :label="t(`core.webhooks.delivery.${row.original.state}`)"
          />
          <p
            v-if="row.original.state === 'retrying' && row.original.nextAttemptAt"
            class="mt-1 text-xs text-muted"
          >
            {{ t('core.webhooks.log-next', { when: brief(row.original.nextAttemptAt) }) }}
          </p>
        </template>
        <template #answer-cell="{ row }">
          {{ answer(row.original) }}
        </template>
        <template #actions-cell="{ row }">
          <UButton
            v-if="row.original.state === 'failed'"
            size="sm"
            color="neutral"
            variant="outline"
            :label="t('core.webhooks.retry')"
            loading-auto
            @click="retry(row.original)"
          />
        </template>
      </TableOrList>
      <UPagination
        v-if="log.total > PAGE_SIZE"
        v-model:page="page"
        :total="log.total"
        :items-per-page="PAGE_SIZE"
      />
    </template>
  </PageSection>
</template>
