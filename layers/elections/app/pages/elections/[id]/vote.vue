<!-- Ballot paper (screens 6 and 7): one contest at a time on a phone and all on one page on a laptop,
     each with its candidates' manifestos to hand, then a review, then the paper is cast once. The voted
     state shows the receipt code once. -->
<script setup lang="ts">
import type { ElectionPage, Paper } from '../../../../shared/views'

const { t } = useT()
const route = useRoute()
const { viewer } = useViewer()
const { refusalOf } = useElectionWords()
const id = computed(() => String(route.params.id))
const back = computed(() => `/elections/${encodeURIComponent(id.value)}`)
const { data, status, error, refresh } = await useAPI<Paper>(() => `/api/elections/${encodeURIComponent(id.value)}/paper`, { key: `elections:paper:${id.value}`, immediate: viewer.value.signedIn })
// The election's page, shared with it: its title for the way back, and the manifestos beside each contest.
const { data: page } = await useAPI<ElectionPage>(() => `/api/elections/${encodeURIComponent(id.value)}/candidates`, { key: `elections:page:${id.value}`, immediate: viewer.value.signedIn })
const candidatesOf = (contestId: string) => page.value?.contests.find(c => c.id === contestId)?.candidates ?? []
const ballot = useBallot(() => data.value, () => id.value)
const refused = computed(() => error.value ? refusalOf(error.value) : null)
const total = computed(() => ballot.contests.value.length)
const filled = computed(() => ballot.contests.value.filter(c => ballot.chosen(c.contestId).length).length)
const trail = computed(() => [{ label: page.value?.election.title ?? t('elections.page.title'), to: back.value }])
// A phone shows one contest at a time: each new one, and the review, start at the top of the screen.
watch([ballot.step, ballot.reviewing], () => window.scrollTo({ top: 0 }))
</script>

<template>
  <PageFrame
    :title="t('elections.ballot.title')"
    :trail="trail"
  >
    <ElectionsSignInFirst
      v-if="!viewer.signedIn"
      :why="t('elections.ballot.sign-in')"
    />
    <RefusalPanel
      v-else-if="refused && !ballot.cast.value"
      :refusal="refused"
    />
    <ElectionsVoted
      v-else-if="ballot.cast.value"
      :receipt="ballot.receipt.value"
      :election-id="id"
    />
    <DataBoundary
      v-else
      :data="data"
      :status="status"
      :error="null"
      @retry="refresh()"
    >
      <div
        v-if="ballot.reviewing.value"
        class="mx-auto max-w-2xl space-y-4"
      >
        <RefusalNotice :refusal="ballot.refusal.value" />
        <ElectionsBallotReview
          :contests="ballot.contests.value"
          :chosen="ballot.chosen"
          @change="ballot.change"
          @cast="ballot.castPaper()"
        />
      </div>
      <div
        v-else
        class="gap-6 lg:grid lg:grid-cols-[minmax(0,1fr)_18rem]"
      >
        <div class="space-y-6">
          <p class="text-sm text-muted lg:hidden">
            {{ t('elections.ballot.step', { step: ballot.step.value + 1, total }) }}
          </p>
          <ElectionsBallotContest
            v-for="(c, i) in ballot.contests.value"
            :key="c.contestId"
            :class="i !== ballot.step.value && 'max-lg:hidden'"
            :contest="c"
            :candidates="candidatesOf(c.contestId)"
            :model-value="ballot.chosen(c.contestId)"
            @update:model-value="v => ballot.choose(c.contestId, v)"
          />
          <div class="flex justify-between gap-2 lg:hidden">
            <UButton
              v-if="ballot.step.value > 0"
              color="neutral"
              variant="outline"
              icon="i-lucide-arrow-left"
              :label="t('elections.ballot.previous')"
              @click="ballot.back()"
            />
            <UButton
              class="ms-auto"
              trailing-icon="i-lucide-arrow-right"
              :label="ballot.step.value < total - 1 ? t('elections.ballot.next') : t('elections.ballot.check')"
              @click="ballot.next()"
            />
          </div>
        </div>
        <div class="max-lg:hidden">
          <div class="lg:sticky-panel">
            <SidePanel :title="t('elections.ballot.your-paper')">
              <div class="space-y-3">
                <p class="text-sm">
                  {{ t('elections.ballot.filled', { filled, total }) }}
                </p>
                <UButton
                  :label="t('elections.ballot.check')"
                  trailing-icon="i-lucide-arrow-right"
                  @click="ballot.reviewing.value = true"
                />
              </div>
            </SidePanel>
          </div>
        </div>
      </div>
    </DataBoundary>
  </PageFrame>
</template>
