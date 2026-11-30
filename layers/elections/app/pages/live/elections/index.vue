<!-- The general meeting's elections (screen 15's way in): those in voting, or closed with paper
     entry still open, that this person helps run. -->
<script setup lang="ts">
import type { ElectionListing } from '../../../../shared/views'

const { t } = useT()
const { range } = useDates()
const { data, status, error, refresh } = await useAPI<ElectionListing>('/api/elections', { key: 'elections:live' })
const meeting = computed(() => (data.value?.elections ?? []).filter(e => e.state === 'voting' || e.state === 'closed'))
</script>

<template>
  <PageLive :title="t('elections.desk.list-title')">
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <div class="mx-auto max-w-md">
        <RecordList v-if="meeting.length">
          <RecordListItem
            v-for="e in meeting"
            :key="e.id"
            :to="`/live/elections/${encodeURIComponent(e.id)}`"
            icon="i-lucide-vote"
            :name="e.title"
            :description="range(e.votingOpensAt, e.votingClosesAt, 'dateTime')"
          />
        </RecordList>
        <EmptyState
          v-else
          icon="i-lucide-vote"
          :title="t('elections.desk.none.title')"
          :description="t('elections.desk.none.description')"
        />
      </div>
    </DataBoundary>
  </PageLive>
</template>
