<!-- Past festivals (FE-38): every festival that is over or archived, newest first, each keeping its own
     home and timetable at /festival/<slug>. -->
<script setup lang="ts">
import type { SiteFestival } from '../../../shared/site'

const { t } = useT()
const { span } = useDates()
const { data, status, error, refresh } = await useAPI<{ festivals: SiteFestival[] }>('/api/festival/public/site/past', { key: 'festival:site:past' })

useSeoMeta({ title: () => t('festival.site.past.title') })
</script>

<template>
  <PageFrame
    :title="t('festival.site.past.title')"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.festivals.length"
        icon="i-lucide-tent"
        :title="t('festival.site.past.none')"
      />
      <RecordList
        v-else
        :label="t('festival.site.past.title')"
      >
        <RecordListItem
          v-for="f in data.festivals"
          :key="f.slug"
          :name="f.name"
          :description="span(f.firstDay, f.lastDay)"
          :to="`/festival/${f.slug}`"
        />
      </RecordList>
    </DataBoundary>
  </PageFrame>
</template>
