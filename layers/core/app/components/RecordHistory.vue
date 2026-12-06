<!-- A record's history panel (UI-12): what happened to it, who did it and when, from the audit trail.
     It reads the trail the first time it opens; a refusal says so, anything else offers Try again. -->
<script setup lang="ts">
import type { RefusalView } from '../utils/refusal'

const props = defineProps<{ recordType: string, recordId: string }>()
const open = defineModel<boolean>('open', { default: false })
const { $api } = useNuxtApp()
const { t, te } = useT()
const history = ref<{ at: number, who: string | null, kind: string, action: string, ability: string | null, detail: Record<string, unknown>, changes: { field: string }[] }[] | null>(null)
// A refusal (403) is said as one; anything else can be tried again from the panel.
const historyFailed = ref<RefusalView | null>(null)
const historyLoading = ref(false)
async function loadHistory() {
  historyFailed.value = null
  historyLoading.value = true
  try {
    history.value = (await $api<{ entries: NonNullable<typeof history.value> }>('/api/core/history', { query: { type: props.recordType, id: props.recordId } })).entries
  }
  catch (error) {
    historyFailed.value = toRefusal(error)
  }
  finally {
    historyLoading.value = false
  }
}
watch(open, (now) => {
  if (now && !history.value && !historyLoading.value) void loadHistory()
})
const { dateTime: when } = useDates()
const { listOf: list } = useModuleWords()
const actionName = (action: string) => (te(`core.history.action.${action}`) ? t(`core.history.action.${action}`) : action)
// What happened, who did it and when, newest first as the server gives them. A person's change has
// a person's icon and the system's own a cog, so the two can be told apart down the line.
const fieldName = useFieldName(props.recordType)
const timeline = computed(() => (history.value ?? []).map((entry, i) => ({
  value: i,
  title: entry.changes.length ? t('core.history.changed', { action: actionName(entry.action), fields: list(entry.changes.map(c => fieldName(c.field))) }) : actionName(entry.action),
  description: entry.who ?? t('core.history.system'),
  date: when(entry.at),
  icon: entry.who ? 'i-lucide-user' : 'i-lucide-cog',
})))
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="t('core.history.title')"
    :description="t('core.history.description')"
  >
    <template #body>
      <UAlert
        v-if="historyFailed"
        role="alert"
        :color="historyFailed.status === 403 ? 'neutral' : 'error'"
        variant="subtle"
        :icon="historyFailed.status === 403 ? 'i-lucide-lock' : 'i-lucide-circle-alert'"
        :title="historyFailed.status === 403 ? t('core.history.unavailable') : t('core.history.failed')"
        :description="historyFailed.status === 403 ? undefined : historyFailed.reason"
        :actions="historyFailed.status === 403 ? undefined : [{ label: t('core.failed.retry'), icon: 'i-lucide-refresh-cw', color: 'neutral', variant: 'outline', loading: historyLoading, onClick: loadHistory }]"
      />
      <EmptyState
        v-else-if="history && !history.length"
        :title="t('core.history.empty')"
        icon="i-lucide-history"
      />
      <UTimeline
        v-else-if="history"
        :items="timeline"
        color="neutral"
        size="xs"
      />
      <div
        v-else
        role="status"
        class="space-y-5"
      >
        <span class="sr-only">{{ t('core.history.loading') }}</span>
        <!-- The line above says it is loading; a skeleton is an alert to a screen reader, so the shapes are hidden. -->
        <div
          v-for="n in 4"
          :key="n"
          aria-hidden="true"
          class="flex gap-3"
        >
          <USkeleton class="size-6 shrink-0 rounded-full" />
          <div class="flex-1 space-y-2">
            <USkeleton class="h-4 w-3/4" />
            <USkeleton class="h-3 w-1/3" />
          </div>
        </div>
      </div>
    </template>
  </USlideover>
</template>
