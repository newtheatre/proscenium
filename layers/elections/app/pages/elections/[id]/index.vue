<!-- An election (screen 2): the notice, the timetable, what is to be decided and, from the close of
     nominations, the candidates with their manifestos (N8). Stand, Vote and Results follow the state. -->
<script setup lang="ts">
import type { ElectionPage } from '../../../../shared/views'

const { t } = useT()
const { viewer } = useViewer()
const route = useRoute()
const { electionStatus } = useElectionWords()
const id = computed(() => String(route.params.id))
const base = computed(() => `/elections/${encodeURIComponent(id.value)}`)
const { data, status, error, refresh } = await useAPI<ElectionPage>(() => `/api/elections/${encodeURIComponent(id.value)}/candidates`, { key: `elections:page:${id.value}` })
const e = computed(() => data.value?.election)
const actions = computed(() => {
  const s = e.value?.state
  const seats = data.value?.contests.some(c => c.kind === 'seats')
  return [
    ...(s === 'voting' ? [{ label: t('elections.page.vote'), icon: 'i-lucide-vote', to: `${base.value}/vote` }] : []),
    ...(s === 'nominations' && seats ? [{ label: t('elections.page.stand'), icon: 'i-lucide-hand', to: `${base.value}/stand` }, { label: t('elections.page.nominate'), icon: 'i-lucide-user-plus', to: `${base.value}/nominate`, lesser: true }] : []),
    ...(s === 'declared' || s === 'final' ? [{ label: t('elections.page.results'), icon: 'i-lucide-trophy', to: `${base.value}/results` }] : []),
    { label: t('elections.page.receipt'), icon: 'i-lucide-receipt', to: '/elections/receipt', lesser: true },
  ]
})
const shown = computed(() => !!e.value && !['draft', 'scheduled', 'nominations', 'cancelled'].includes(e.value.state))
</script>

<template>
  <PageFrame
    :title="e?.title ?? t('elections.page.title')"
    width="reading"
  >
    <template
      v-if="e"
      #status
    >
      <StatusBadge v-bind="electionStatus(e.state)" />
    </template>
    <template
      v-if="e"
      #primary
    >
      <PageActions :actions="actions" />
    </template>
    <ElectionsSignInFirst
      v-if="!viewer.signedIn && error"
      :why="t('elections.page.sign-in')"
    />
    <DataBoundary
      v-else
      :data="data"
      :status="status"
      :error="error"
      @retry="refresh()"
    >
      <template #default="{ data: d }">
        <div class="space-y-6">
          <PageSection
            v-if="d.election.notice"
            :title="t('elections.page.notice')"
          >
            <MarkdownText :text="d.election.notice" />
          </PageSection>
          <PageSection :title="t('elections.timetable.title')">
            <ElectionsTimetable
              :election="d.election"
              audience="public"
            />
          </PageSection>
          <PageSection
            v-for="c in d.contests"
            :key="c.id"
            :title="c.title"
            :description="c.kind === 'motion' ? t('elections.contest-kinds.motion') : t('elections.contests.seats', { count: c.seats })"
          >
            <MarkdownText
              v-if="c.motionText"
              :text="c.motionText"
            />
            <ElectionsCandidates
              v-else-if="shown"
              :candidates="c.candidates"
            />
            <p
              v-else
              class="text-sm text-muted"
            >
              {{ t('elections.page.candidates-later') }}
            </p>
            <div
              v-if="d.election.state === 'nominations' && c.kind === 'seats'"
              class="mt-3 flex flex-wrap gap-2"
            >
              <UButton
                :to="`${base}/stand?contest=${encodeURIComponent(c.id)}`"
                icon="i-lucide-hand"
                color="neutral"
                variant="outline"
                size="sm"
                :label="t('elections.page.stand-for')"
                :aria-label="t('elections.page.stand-for-named', { contest: c.title })"
              />
              <UButton
                :to="`${base}/nominate?contest=${encodeURIComponent(c.id)}`"
                icon="i-lucide-user-plus"
                color="neutral"
                variant="ghost"
                size="sm"
                :label="t('elections.page.nominate-for')"
                :aria-label="t('elections.page.nominate-for-named', { contest: c.title })"
              />
            </div>
          </PageSection>
        </div>
      </template>
    </DataBoundary>
  </PageFrame>
</template>
