<!-- My productions (S13, PD-05): the productions I am on now, each with the positions I hold, opening
     its workspace. Tasks across them join when tasks are built. -->
<script setup lang="ts">
import type { MyProduction } from '../../../../shared/productions'

const { t } = useT()
const { range, day } = useDates()
const { data, status, error, refresh } = await useAPI<{ productions: MyProduction[] }>('/api/productions/mine', { key: 'productions:mine' })
const when = (p: MyProduction) => p.firstStartsAt && p.lastEndsAt ? range(p.firstStartsAt, p.lastEndsAt) : p.firstStartsAt ? day(p.firstStartsAt) : t('productions.mine.no-dates')
</script>

<template>
  <PageFrame
    :title="t('productions.navigation.mine.label')"
    :description="t('productions.mine.help')"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: d }">
        <EmptyState
          v-if="!d.productions.length"
          icon="i-lucide-drama"
          :title="t('productions.mine.empty')"
          :description="t('productions.mine.empty-help')"
        />
        <RecordList
          v-else
          :label="t('productions.navigation.mine.label')"
        >
          <RecordListItem
            v-for="p in d.productions"
            :key="p.id"
            :to="`/members/productions/${encodeURIComponent(p.slug)}`"
            icon="i-lucide-drama"
            :name="p.title"
            :description="`${p.positions.join(' · ')} · ${when(p)}`"
          />
        </RecordList>
      </template>
    </DataBoundary>
  </PageFrame>
</template>
