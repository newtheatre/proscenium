<!-- Audit log (Foundations part 5, Admin > Audit): every change the site recorded, newest first,
     with who made it, what it did and what allowed it. Filter by person, module, what did it and
     when; search by the route, job or ability behind a change. Each row opens the whole change. -->
<script setup lang="ts">
import { activityList } from '../../../../shared/lists'
import type { Activity } from '../../../../shared/activity'

const ROUTE = '/api/audit/activity'

const { t } = useT()
const { dateTime } = useDates()
const words = useAuditWords()
const { data: options } = await useAPI<{ modules: string[], canExport: boolean }>('/api/audit/options', { key: 'audit:options' })

const list = computed(() => ({
  ...activityList,
  filters: {
    person: { ...activityList.filters.person, label: t('audit.log.filter.person') },
    module: { ...activityList.filters.module, label: t('audit.log.filter.module') },
    source: { ...activityList.filters.source, label: t('audit.log.filter.source'), options: activityList.filters.source.options.map(o => ({ value: o.value, label: words.sourceKind(o.value) })) },
    allowed: { ...activityList.filters.allowed, label: t('audit.log.filter.allowed'), options: activityList.filters.allowed.options.map(o => ({ value: o.value, label: words.allowedBy(o.value) })) },
    when: { ...activityList.filters.when, label: t('audit.log.filter.when'), presets: activityList.filters.when.presets.map(p => ({ value: p.value, label: t(`audit.log.presets.${p.value}`) })) },
  },
  sorts: { when: { ...activityList.sorts.when, label: t('audit.log.column.when') } },
  columns: Object.fromEntries(Object.entries(activityList.columns).map(([key, c]) => [key, { ...c, label: t(`audit.log.column.${key}`) }])),
  views: Object.fromEntries(Object.entries(activityList.views).map(([key, v]) => [key, { ...v, label: t(`audit.log.view.${key}`) }])),
}))
const filterOptions = computed(() => ({
  module: (options.value?.modules ?? []).map(id => ({ value: id, label: words.moduleName(id) })).sort((a, b) => a.label.localeCompare(b.label, 'en-GB')),
}))

// A card on a phone is titled by this, so it says what happened; who and when follow beneath.
const rowLabel = (c: Activity) => words.headline(c)
const more = (c: Activity) => Math.max(0, c.entries.filter(e => e.recordType).length - 1)
</script>

<template>
  <PageList
    :title="t('audit.navigation.log.label')"
    :description="t('audit.log.description')"
    :route="ROUTE"
    :list="list"
    :filter-options="filterOptions"
    :row-to="(c: Activity) => `/admin/audit/${c.id}`"
    :row-label="rowLabel"
    export-route="/api/audit/export"
    :can-export="options?.canExport ?? false"
    :empty="{ title: t('audit.log.empty'), description: t('audit.log.empty-help'), icon: 'i-lucide-scroll-text' }"
  >
    <template #cell-who="{ row }">
      <span class="font-medium text-highlighted">{{ words.who(row) }}</span>
      <span
        v-if="row.who"
        class="block text-sm text-muted"
      >{{ words.sourceKind(row.sourceKind) }}</span>
    </template>
    <template #cell-what="{ row }">
      <span class="text-highlighted">{{ words.headline(row) }}</span>
      <span
        v-if="more(row)"
        class="ms-1 text-sm text-muted"
      >{{ t('audit.log.more', { count: more(row) }) }}</span>
      <span class="block text-sm text-muted">{{ row.ability ? words.ability(row.ability) : row.source ?? words.sourceKind(row.sourceKind) }}</span>
    </template>
    <template #cell-when="{ row }">
      {{ dateTime(row.at) }}
    </template>
    <template #cell-allowed="{ row }">
      <StatusBadge
        v-if="row.allowedBy === 'refused'"
        tone="danger"
        :label="t('audit.change.refused')"
      />
      <template v-else>
        {{ words.allowedBy(row.allowedBy) }}
      </template>
    </template>
  </PageList>
</template>
