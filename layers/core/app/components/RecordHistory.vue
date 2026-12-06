<!-- A record's history panel, from the audit trail: what happened, who did it and when, newest first.
     A run of changes by the system (follow-on work after a person's change) folds into one line that
     opens, so the change a person made is not buried among them. -->
<script setup lang="ts">
import type { RefusalView } from '../utils/refusal'
import { foldSystemRuns, type RecordHistoryEntry } from '../utils/history'

const props = defineProps<{ recordType: string, recordId: string }>()
const open = defineModel<boolean>('open', { required: true })
const { t, te } = useT()
const { $api } = useNuxtApp()
const { toRefusal } = useRefusal()

const history = ref<RecordHistoryEntry[] | null>(null)
// A refusal (403) is said as one; anything else can be tried again from the panel.
const failed = ref<RefusalView | null>(null)
const loading = ref(false)
async function load() {
  failed.value = null
  loading.value = true
  try {
    history.value = (await $api<{ entries: RecordHistoryEntry[] }>('/api/core/history', { query: { type: props.recordType, id: props.recordId } })).entries
  }
  catch (error) {
    failed.value = toRefusal(error)
  }
  finally {
    loading.value = false
  }
}
watch(open, (now) => {
  if (now && !history.value && !loading.value) void load()
})

const { dateTime: when } = useDates()
const { listOf: list } = useModuleWords()
const actionName = (action: string) => (te(`core.history.action.${action}`) ? t(`core.history.action.${action}`) : action)
const fieldName = useFieldName(props.recordType)
interface Line { value: number | string, title: string, description?: string, date: string, icon: string, fold?: string }
// A person's change has a person's icon and the system's own a cog, so the two can be told apart down the line.
const line = (entry: RecordHistoryEntry, index: number): Line => ({
  value: index,
  title: entry.changes.length ? t('core.history.changed', { action: actionName(entry.action), fields: list(entry.changes.map(c => fieldName(c.field))) }) : actionName(entry.action),
  description: entry.who ?? t('core.history.system'),
  date: when(entry.at),
  icon: entry.who ? 'i-lucide-user' : 'i-lucide-cog',
})
const opened = ref(new Set<string>())
function toggle(key: string) {
  const next = new Set(opened.value)
  if (!next.delete(key)) next.add(key)
  opened.value = next
}
const timeline = computed<Line[]>(() => foldSystemRuns(history.value ?? []).flatMap((l) => {
  if (l.kind === 'entry') return [line(l.entry, l.index)]
  const fold: Line = { value: l.key, fold: l.key, title: t('core.history.system-run', { count: l.entries.length }), date: when(l.entries[0]!.entry.at), icon: 'i-lucide-cog' }
  return [fold, ...(opened.value.has(l.key) ? l.entries.map(e => line(e.entry, e.index)) : [])]
}))
</script>

<template>
  <USlideover
    v-model:open="open"
    :title="t('core.history.title')"
    :description="t('core.history.description')"
  >
    <template #body>
      <UAlert
        v-if="failed"
        role="alert"
        :color="failed.status === 403 ? 'neutral' : 'error'"
        variant="subtle"
        :icon="failed.status === 403 ? 'i-lucide-lock' : 'i-lucide-circle-alert'"
        :title="failed.status === 403 ? t('core.history.unavailable') : t('core.history.failed')"
        :description="failed.status === 403 ? undefined : failed.reason"
        :actions="failed.status === 403 ? undefined : [{ label: t('core.failed.retry'), icon: 'i-lucide-refresh-cw', color: 'neutral', variant: 'outline', loading, onClick: load }]"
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
      >
        <template #title="{ item }">
          <UButton
            v-if="item.fold"
            variant="link"
            color="neutral"
            class="p-0 font-medium"
            :trailing-icon="opened.has(item.fold) ? 'i-lucide-chevron-up' : 'i-lucide-chevron-down'"
            :aria-expanded="opened.has(item.fold)"
            :label="item.title"
            @click="toggle(item.fold)"
          />
          <template v-else>
            {{ item.title }}
          </template>
        </template>
      </UTimeline>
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
