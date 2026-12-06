<!-- Saved copies (REP-10): every copy of a report this person may open today, newest first, with its
     question and whether it is ready. Opening one checks the figures' abilities again (R6). -->
<script setup lang="ts">
import type { RunListed } from '../../../../composables/useRunState'

definePageMeta({ layout: 'console' })

const { t } = useT()
const { dateTime } = useDates()
const questionText = useQuestionText()
const { words, keyName } = useReportWords()
const questionOf = (q: RunListed['question']) => questionText(q.scope.title, q.period, { by: q.rowsBy ? keyName(q.rowsBy, q.keyLabels) : undefined, across: q.acrossBy ? keyName(q.acrossBy, q.keyLabels) : undefined })
const { badge } = useRunState()
const { data, status, error, refresh } = await useAPI<{ runs: RunListed[] }>('/api/reports/runs', { key: 'reports:runs' })

// A copy is found by the report's name or its question ("Autumn 2026", "by performance").
const route = useRoute()
const router = useRouter()
// The words searched for live in the address, so back, refresh and a shared link keep them.
const search = computed({
  get: () => typeof route.query.q === 'string' ? route.query.q : '',
  set: (q: string) => void router.replace({ query: { ...route.query, q: q || undefined } }),
})
const searching = ref(!!search.value)
const runs = computed(() => {
  const asked = search.value.trim().toLowerCase()
  const all = data.value?.runs ?? []
  return asked ? all.filter(run => `${words(run.name)} ${questionOf(run.question)}`.toLowerCase().includes(asked)) : all
})
</script>

<template>
  <PageFrame
    :title="t('reports.runs.title')"
    :description="t('reports.runs.description')"
    :trail="[{ label: t('reports.title'), to: '/console/reports' }]"
  >
    <template
      v-if="data?.runs.length"
      #primary
    >
      <SearchToggle
        v-model="search"
        v-model:open="searching"
        :label="t('reports.runs.search')"
      />
    </template>
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.runs.length"
        :title="t('reports.runs.empty')"
        :description="t('reports.runs.empty-description')"
        icon="i-lucide-files"
      />
      <EmptyState
        v-else-if="!runs.length"
        :title="t('reports.runs.no-match', { search: search.trim() })"
        icon="i-lucide-search-x"
        :action="{ label: t('reports.clear-search'), color: 'neutral', variant: 'outline', onClick: () => { search = '' } }"
      />
      <RecordList
        v-else
        :label="t('reports.runs.title')"
      >
        <RecordListItem
          v-for="run in runs"
          :key="run.id"
          :to="`/console/reports/runs/${run.id}`"
          icon="i-lucide-file-chart-column"
          :name="words(run.name)"
          :description="`${questionOf(run.question)}. ${t(run.mine ? 'reports.runs.made-by-me' : 'reports.runs.made', { when: dateTime(run.createdAt) })}`"
        >
          <!-- A ready copy is the usual case, so only a copy that is not ready says its state. -->
          <template
            v-if="run.state !== 'done'"
            #trailing
          >
            <UBadge
              v-bind="badge(run.state)"
              variant="subtle"
            />
          </template>
        </RecordListItem>
      </RecordList>
    </DataBoundary>
  </PageFrame>
</template>
