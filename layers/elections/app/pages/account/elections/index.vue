<!-- Your elections (screen 11, EL-34): what is open to the person now, where they have voted (never how),
     and their nominations with their states, the returning officer's reason for a rejection, and their answers. -->
<script setup lang="ts">
import type { MyElections, MyNomination } from '../../../../shared/views'

const { t } = useT()
const { dateTime } = useDates()
const { nominationStatus } = useElectionWords()
const { $api } = useNuxtApp()
const { data, status, error, refresh } = await useAsyncData('elections:mine', async () => {
  const [me, mine] = await Promise.all([
    $api<MyElections>('/api/elections/me'),
    $api<{ nominations: MyNomination[] }>('/api/elections/nominations/mine'),
  ])
  return { ...me, nominations: mine.nominations }
})
const { accept, decline, withdraw, mayWithdraw, refusal } = useMyNominations(refresh)
const empty = computed(() => !!data.value && !data.value.open.length && !data.value.voted.length && !data.value.nominations.length)
const describe = (n: MyNomination) => [n.contest, n.ballotName, n.rejectionReason ? t('elections.nominations.reason', { reason: n.rejectionReason }) : null].filter(Boolean).join(' · ')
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
        <RefusalNotice :refusal="refusal" />
        <RecordList
          v-if="data.nominations.length"
          :label="t('elections.mine.nominations')"
        >
          <RecordListItem
            v-for="n in data.nominations"
            :key="n.id"
            :to="href(n.electionId)"
            :name="n.election"
            :description="describe(n)"
          >
            <StatusBadge v-bind="nominationStatus(n.state)" />
            <template v-if="n.state === 'awaiting-acceptance'">
              <UButton
                :label="t('elections.mine.accept')"
                size="sm"
                @click="accept(n)"
              />
              <UButton
                :label="t('elections.mine.decline')"
                color="neutral"
                variant="outline"
                size="sm"
                @click="decline(n)"
              />
            </template>
            <UButton
              v-else-if="mayWithdraw(n)"
              :label="t('elections.mine.withdraw')"
              color="neutral"
              variant="outline"
              size="sm"
              @click="withdraw(n)"
            />
          </RecordListItem>
        </RecordList>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
