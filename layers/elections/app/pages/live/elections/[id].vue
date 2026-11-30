<!-- The meeting desk (screen 15; EL-27 to EL-29): turnout so far, handing over a paper to one
     person at a time, the shows of hands, and the paper ballots entered in batches. The figures are
     read again every ten seconds, so every desk in the room keeps up. -->
<script setup lang="ts">
import { useIntervalFn } from '@vueuse/core'
import type { DeskContest, DeskView, PaperContest } from '../../../../shared/views'

const REFRESH_MS = 10_000 // not-policy: part 5's turnout pace, no more than once every ten seconds

const { t } = useT()
const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, status, error, refresh } = await useAPI<DeskView>(() => `/api/elections/${encodeURIComponent(id.value)}/desk`, { key: `elections:desk:${id.value}` })
useIntervalFn(() => { void refresh() }, REFRESH_MS)

const voting = computed(() => data.value?.election.state === 'voting')
const entering = computed(() => !!data.value && ['voting', 'closed'].includes(data.value.election.state) && data.value.election.paperEntryDoneAt === null)
const facts = computed(() => {
  const turnout = data.value?.turnout
  if (!turnout) return []
  return [
    { label: t('elections.desk.facts.voted'), value: turnout.voted, strong: true },
    { label: t('elections.desk.facts.in-person'), value: turnout.inPerson },
    ...(turnout.entitled === null ? [] : [{ label: t(voting.value ? 'elections.desk.facts.entitled-now' : 'elections.desk.facts.entitled'), value: turnout.entitled }]),
  ]
})
const hands = computed(() => data.value?.contests.filter(c => c.voting === 'show-of-hands') ?? [])
const ballots = computed(() => (data.value?.contests.filter(c => c.paper) ?? []) as (DeskContest & { paper: PaperContest })[])
const batchFor = ref<(DeskContest & { paper: PaperContest }) | null>(null)
const batchOpen = computed({ get: () => !!batchFor.value, set: (v: boolean) => { if (!v) batchFor.value = null } })
const left = (c: DeskContest) => (data.value?.turnout.inPerson ?? 0) - c.papersEntered
</script>

<template>
  <PageLive
    :title="t('elections.desk.title')"
    :context="data?.election.title"
    back="/live/elections"
  >
    <DataBoundary
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: d }">
        <div class="mx-auto max-w-3xl space-y-6">
          <FactStrip
            :facts="facts"
            framed
          />
          <ElectionsDeskFind
            :election-id="d.election.id"
            :open="voting"
            @handed="refresh()"
          />
          <ElectionsDeskHands
            v-for="contest in hands"
            :key="contest.id"
            :contest="contest"
            :open="['voting', 'closed'].includes(d.election.state)"
            @recorded="refresh()"
          />
          <PageSection
            v-if="ballots.length"
            :title="t('elections.desk.papers')"
            :description="t(d.election.paperEntryDoneAt === null ? 'elections.desk.papers-help' : 'elections.desk.papers-done')"
          >
            <RecordList flush>
              <RecordListItem
                v-for="contest in ballots"
                :key="contest.id"
                :name="contest.title"
                :description="t('elections.desk.papers-count', { entered: contest.papersEntered, handed: d.turnout.inPerson })"
              >
                <template #trailing>
                  <UButton
                    v-if="entering && left(contest) > 0"
                    color="neutral"
                    variant="outline"
                    :label="t('elections.desk.enter-papers')"
                    @click="batchFor = contest"
                  />
                </template>
              </RecordListItem>
            </RecordList>
          </PageSection>
        </div>
        <ElectionsPaperBatch
          v-if="batchFor"
          v-model:open="batchOpen"
          :contest="batchFor"
          :left="left(batchFor)"
          @entered="refresh()"
        />
      </template>
    </DataBoundary>
  </PageLive>
</template>
