<!-- Your elections (screen 11, in part): the person's nominations in every election, newest first,
     each with its state and, when rejected, the returning officer's reason, which only they see. -->
<script setup lang="ts">
import type { MyNomination } from '../../../../shared/views'

const { t } = useT()
const { nominationStatus } = useElectionWords()
const { data, status, error, refresh } = await useAPI<{ nominations: MyNomination[] }>('/api/elections/nominations/mine', { key: 'elections:mine' })
const describe = (n: MyNomination) => [n.contest, n.ballotName, n.rejectionReason ? t('elections.nominations.reason', { reason: n.rejectionReason }) : null].filter(Boolean).join(' · ')
</script>

<template>
  <PageFrame
    :title="t('elections.navigation.mine.label')"
    :description="t('elections.mine.help')"
    :trail="[{ label: t('core.account.title'), to: '/account' }]"
    width="reading"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <EmptyState
        v-if="!data?.nominations.length"
        icon="i-lucide-vote"
        :title="t('elections.mine.none')"
      />
      <RecordList
        v-else
        :label="t('elections.mine.nominations')"
      >
        <RecordListItem
          v-for="n in data.nominations"
          :key="n.id"
          :to="`/elections/${encodeURIComponent(n.electionId)}`"
          :name="n.election"
          :description="describe(n)"
        >
          <StatusBadge v-bind="nominationStatus(n.state)" />
        </RecordListItem>
      </RecordList>
    </DataBoundary>
  </PageFrame>
</template>
