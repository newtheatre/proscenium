<!-- Your elections (screen 11, EL-34): what is open to the person now, where they have voted (never how),
     requests to support someone, and their nominations with their states and the nominee's own acts. -->
<script setup lang="ts">
import type { MyElections, MyNomination, SupportRequest } from '../../../../shared/views'

const { t } = useT()
const { dateTime } = useDates()
const { $api } = useNuxtApp()
const { data, status, error, refresh } = await useAsyncData('elections:mine', async () => {
  const [me, mine] = await Promise.all([
    $api<MyElections>('/api/elections/me'),
    $api<{ nominations: MyNomination[], requests: SupportRequest[] }>('/api/elections/nominations/mine'),
  ])
  return { ...me, nominations: mine.nominations, requests: mine.requests }
})
const empty = computed(() => !!data.value && !data.value.open.length && !data.value.voted.length && !data.value.nominations.length && !data.value.requests.length)
function openLine(e: MyElections['open'][number]): string {
  if (e.voted) return t('elections.mine.open-voted', { when: dateTime(e.closesAt) })
  return t(e.state === 'voting' ? 'elections.mine.open-voting' : 'elections.mine.open-nominations', { when: dateTime(e.closesAt) })
}
const href = (id: string, page = '') => `/elections/${encodeURIComponent(id)}${page}`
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
        v-if="empty"
        icon="i-lucide-vote"
        :title="t('elections.mine.none')"
      />
      <div
        v-else-if="data"
        class="space-y-6"
      >
        <RecordList
          v-if="data.open.length"
          :label="t('elections.mine.open')"
        >
          <RecordListItem
            v-for="e in data.open"
            :key="e.id"
            :to="href(e.id)"
            :name="e.title"
            :description="openLine(e)"
          >
            <UButton
              v-if="e.state === 'voting' && !e.voted"
              :to="href(e.id, '/vote')"
              :label="t('elections.mine.vote')"
              color="neutral"
              variant="outline"
              size="sm"
            />
            <UButton
              v-else-if="e.state === 'nominations'"
              :to="href(e.id, '/stand')"
              :label="t('elections.mine.stand')"
              color="neutral"
              variant="outline"
              size="sm"
            />
          </RecordListItem>
        </RecordList>
        <RecordList
          v-if="data.voted.length"
          :label="t('elections.mine.voted')"
        >
          <RecordListItem
            v-for="e in data.voted"
            :key="e.id"
            :to="href(e.id)"
            :name="e.title"
            :description="t(e.channel === 'in-person' ? 'elections.mine.voted-in-person' : 'elections.mine.voted-online')"
          />
        </RecordList>
        <RecordList
          v-if="data.requests.length"
          :label="t('elections.mine.requests')"
        >
          <RecordListItem
            v-for="r in data.requests"
            :key="r.id"
            :to="`/elections/requests/${encodeURIComponent(r.id)}`"
            :name="t(`elections.support.asks-${r.kind}`, { name: r.ballotName, contest: r.contest, election: r.election })"
          >
            <UButton
              :to="`/elections/requests/${encodeURIComponent(r.id)}`"
              :label="t('elections.support.answer')"
              color="neutral"
              variant="outline"
              size="sm"
            />
          </RecordListItem>
        </RecordList>
        <ElectionsMyNominations
          v-if="data.nominations.length"
          :nominations="data.nominations"
          @changed="refresh()"
        />
      </div>
    </DataBoundary>
  </PageFrame>
</template>
