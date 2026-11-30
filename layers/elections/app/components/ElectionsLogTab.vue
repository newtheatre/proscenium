<!-- The election log (screen 14f): what happened and when, newest first, in numbers and roles only,
     never names or choices (0011). -->
<script setup lang="ts">
import type { ContestView, LogEntry } from '../../shared/views'

const props = defineProps<{ electionId: string, contests: ContestView[] }>()

const { t, te } = useT()
const { dateTime } = useDates()
const { data, status, error, refresh } = await useAPI<{ log: LogEntry[] }>(`/api/elections/${encodeURIComponent(props.electionId)}/log`, { key: `elections:log:${props.electionId}` })

const TIMES = new Set(['from', 'to'])
function figure(key: string, value: number | string | null): string {
  const shown = key === 'role'
    ? t(`elections.roles.${value}`)
    : key === 'contest' ? props.contests.find(c => c.id === value)?.title ?? String(value) : TIMES.has(key) ? dateTime(Number(value)) : String(value)
  return te(`elections.log.figures.${key}`) ? t(`elections.log.figures.${key}`, { value: shown }) : `${key}: ${shown}`
}
const items = computed(() => (data.value?.log ?? []).map(entry => ({
  date: dateTime(entry.at),
  title: t(`elections.log.actions.${entry.action}`),
  description: [
    entry.actorRole ? t(entry.actorRole === 'system' ? 'elections.log.by-system' : `elections.roles.${entry.actorRole}`) : null,
    ...Object.entries(entry.figures).map(([key, value]) => figure(key, value)),
  ].filter(Boolean).join(' · '),
  icon: 'i-lucide-dot',
})))
</script>

<template>
  <PageSection :title="t('elections.overview.tabs.log')">
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <UTimeline
        v-if="items.length"
        :items="items"
        size="xs"
        :ui="{ date: 'text-muted' }"
      />
      <p
        v-else
        class="text-sm text-muted"
      >
        {{ t('elections.log.none') }}
      </p>
    </DataBoundary>
  </PageSection>
</template>
