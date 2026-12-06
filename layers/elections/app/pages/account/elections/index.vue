<!-- Your elections (screen 11, EL-34): what waits on the person first (requests to support someone, their
     nominations with the nominee's own acts), then what is open to them now, then where they have voted
     (never how). Each part has a heading, so a phone reader can tell them apart. -->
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
        <PageSection
          v-if="data.requests.length"
          :title="t('elections.mine.requests')"
          :description="t('elections.mine.requests-help')"
        >
          <RecordList
            :label="t('elections.mine.requests')"
            flush
          >
            <RecordListItem
              v-for="r in data.requests"
              :key="r.id"
              :to="`/elections/requests/${encodeURIComponent(r.id)}`"
              :name="t(`elections.support.asks-${r.kind}`, { name: r.ballotName, contest: r.contest, election: r.election })"
            >
              <template #trailing>
                <UButton
                  :to="`/elections/requests/${encodeURIComponent(r.id)}`"
                  :label="t('elections.support.answer')"
                  size="sm"
                />
              </template>
            </RecordListItem>
          </RecordList>
        </PageSection>
        <ElectionsMyNominations
          v-if="data.nominations.length"
          :nominations="data.nominations"
          @changed="refresh()"
        />
        <PageSection
          v-if="data.open.length"
          :title="t('elections.mine.open')"
        >
          <RecordList
            :label="t('elections.mine.open')"
            flush
          >
            <RecordListItem
              v-for="e in data.open"
              :key="e.id"
              :to="href(e.id)"
              :name="e.title"
              :description="openLine(e)"
            >
              <template
                v-if="(e.state === 'voting' && !e.voted) || e.state === 'nominations'"
                #trailing
              >
                <UButton
                  v-if="e.state === 'voting'"
                  :to="href(e.id, '/vote')"
                  :label="t('elections.mine.vote')"
                  :aria-label="t('elections.mine.vote-in', { election: e.title })"
                  size="sm"
                />
                <UButton
                  v-else
                  :to="href(e.id, '/stand')"
                  :label="t('elections.mine.stand')"
                  :aria-label="t('elections.mine.stand-in', { election: e.title })"
                  color="neutral"
                  variant="outline"
                  size="sm"
                />
              </template>
            </RecordListItem>
          </RecordList>
        </PageSection>
        <PageSection
          v-if="data.voted.length"
          :title="t('elections.mine.voted')"
          :description="t('elections.mine.voted-help')"
        >
          <RecordList
            :label="t('elections.mine.voted')"
            flush
          >
            <RecordListItem
              v-for="e in data.voted"
              :key="e.id"
              :to="href(e.id)"
              :name="e.title"
              :description="t(e.channel === 'in-person' ? 'elections.mine.voted-in-person' : 'elections.mine.voted-online')"
            />
          </RecordList>
        </PageSection>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
